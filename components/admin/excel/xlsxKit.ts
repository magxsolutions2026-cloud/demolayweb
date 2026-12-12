import type { Workbook, Worksheet } from 'exceljs';
import { CHAPTER_NAME } from '@/lib/brand';

/**
 * Shared Excel building blocks for every admin export, so all sheets look alike:
 * chapter title, maroon header row with filters, zebra rows, peso and date formats, bold totals.
 * exceljs is loaded on demand, only when an export is clicked.
 */

export type XType = 'text' | 'money' | 'int' | 'date';
export type XCol = { header: string; type?: XType; width?: number };
export type XValue = string | number | null | undefined;

const MAROON = 'FF730E1B';
const GOLD = 'FFD4AF37';
const ZEBRA = 'FFF8F4EA';
const BAND = 'FFF1E4C3';
const LINE = 'FFD9D2C3';
const MONEY_FMT = '"₱"#,##0.00;[Red]-"₱"#,##0.00';
const DATE_FMT = 'mmm d, yyyy';

const solid = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } });
const hair = { style: 'thin' as const, color: { argb: LINE } };

/** 'YYYY-MM-DD' (or an ISO timestamp) to a real Excel date; anything else stays as text. */
function toDate(v: XValue): Date | string | null {
  if (v === null || v === undefined || v === '') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v));
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : String(v);
}

function cellValue(v: XValue, type: XType = 'text') {
  if (v === null || v === undefined || v === '') return null;
  if (type === 'date') return toDate(v);
  if (type === 'money' || type === 'int') return Number(v) || 0;
  return String(v);
}

export async function newWorkbook(): Promise<Workbook> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = CHAPTER_NAME;
  wb.created = new Date();
  return wb;
}

/** One worksheet with a title block, a styled header row and helpers to add rows. */
export class XSheet {
  readonly ws: Worksheet;
  private zebra = false;
  private headerRow = 0;

  constructor(
    wb: Workbook,
    name: string,
    readonly cols: XCol[],
    opts: { title: string; subtitle?: string },
  ) {
    this.ws = wb.addWorksheet(name.slice(0, 31), { pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    const n = cols.length;
    const brand = this.ws.addRow([CHAPTER_NAME]);
    brand.font = { size: 10, italic: true, color: { argb: 'FF7A7A7A' } };
    brand.alignment = { horizontal: 'left' };
    const title = this.ws.addRow([opts.title]);
    title.font = { size: 15, bold: true, color: { argb: MAROON } };
    title.height = 22;
    title.alignment = { horizontal: 'left', vertical: 'middle' };
    this.ws.mergeCells(1, 1, 1, n);
    this.ws.mergeCells(2, 1, 2, n);
    if (opts.subtitle) {
      const sub = this.ws.addRow([opts.subtitle]);
      sub.font = { size: 10.5, italic: true, color: { argb: 'FF555555' } };
      sub.alignment = { horizontal: 'left' };
      this.ws.mergeCells(3, 1, 3, n);
    }
    this.ws.addRow([]);
    cols.forEach((c, i) => {
      const col = this.ws.getColumn(i + 1);
      if (c.type === 'money') col.numFmt = MONEY_FMT;
      if (c.type === 'date') col.numFmt = DATE_FMT;
    });
  }

  /** Maroon header row with filters; rows above it stay frozen while scrolling. */
  header(labels = this.cols.map((c) => c.header)) {
    const row = this.ws.addRow(labels);
    row.height = 20;
    row.eachCell((cell, i) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = solid(MAROON);
      cell.border = { bottom: { style: 'medium', color: { argb: GOLD } } };
      cell.alignment = { vertical: 'middle', horizontal: this.isNumeric(i - 1) ? 'right' : 'left', indent: this.isNumeric(i - 1) ? 0 : 1 };
    });
    if (!this.headerRow) {
      this.headerRow = row.number;
      this.ws.views = [{ state: 'frozen', ySplit: row.number }];
    }
    this.zebra = false;
    return row;
  }

  /** Filter arrows on the header for a plain table (skip on grouped sheets). */
  filter() {
    if (this.headerRow) this.ws.autoFilter = { from: { row: this.headerRow, column: 1 }, to: { row: this.headerRow, column: this.cols.length } };
  }

  row(values: XValue[]) {
    const row = this.ws.addRow(values.map((v, i) => cellValue(v, this.cols[i]?.type)));
    row.eachCell({ includeEmpty: true }, (cell, i) => {
      if (i > this.cols.length) return;
      cell.border = { bottom: hair };
      if (this.zebra) cell.fill = solid(ZEBRA);
      cell.alignment = this.isNumeric(i - 1) ? { vertical: 'top', horizontal: 'right' } : { vertical: 'top', wrapText: true, indent: 1 };
    });
    this.zebra = !this.zebra;
    return row;
  }

  /** Full-width band naming a group (e.g. one chapter), merged across all columns. */
  band(text: string) {
    const row = this.ws.addRow([text]);
    this.ws.mergeCells(row.number, 1, row.number, this.cols.length);
    const cell = row.getCell(1);
    cell.font = { bold: true, size: 11.5, color: { argb: MAROON } };
    cell.fill = solid(BAND);
    cell.border = { top: { style: 'thin', color: { argb: GOLD } }, bottom: { style: 'thin', color: { argb: GOLD } } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    row.height = 20;
    this.zebra = false;
    return row;
  }

  /** Bold total line; `values` are placed by column index, the label spans the empty columns before the first value. */
  total(label: string, values: Record<number, XValue>, opts: { strong?: boolean } = {}) {
    const arr: XValue[] = this.cols.map((_, i) => (i === 0 ? label : values[i]));
    const row = this.ws.addRow(arr.map((v, i) => cellValue(v, i === 0 ? 'text' : this.cols[i]?.type)));
    row.eachCell({ includeEmpty: true }, (cell, i) => {
      if (i > this.cols.length) return;
      cell.font = { bold: true, color: opts.strong ? { argb: MAROON } : undefined };
      cell.border = { top: { style: opts.strong ? 'medium' : 'thin', color: { argb: opts.strong ? MAROON : 'FF999999' } } };
      if (opts.strong) cell.fill = solid(ZEBRA);
      if (this.isNumeric(i - 1)) cell.alignment = { horizontal: 'right' };
    });
    const first = Math.min(...Object.keys(values).map(Number), this.cols.length);
    if (first > 1) this.ws.mergeCells(row.number, 1, row.number, first);
    row.getCell(1).alignment = { horizontal: 'left' };
    return row;
  }

  /** Two-column "Label | value" lines, for summaries. */
  pair(label: string, value: XValue, type: XType = 'money', bold = false) {
    const row = this.ws.addRow([label, cellValue(value, type)]);
    row.getCell(1).font = { bold };
    const v = row.getCell(2);
    v.font = { bold };
    if (type === 'money') v.numFmt = MONEY_FMT;
    if (type === 'date') v.numFmt = DATE_FMT;
    v.alignment = { horizontal: 'right' };
    return row;
  }

  blank() {
    this.ws.addRow([]);
    this.zebra = false;
  }

  private isNumeric(i: number) {
    const t = this.cols[i]?.type;
    return t === 'money' || t === 'int' || t === 'date';
  }

  /** Column widths from the header and content (merged title rows are ignored). */
  fit() {
    this.cols.forEach((c, i) => {
      if (c.width) {
        this.ws.getColumn(i + 1).width = c.width;
        return;
      }
      let max = c.header.length;
      this.ws.getColumn(i + 1).eachCell({ includeEmpty: false }, (cell) => {
        if (Number(cell.row) <= (this.headerRow || 4) || cell.isMerged) return;
        const v = cell.value;
        const len = v instanceof Date ? 12 : typeof v === 'number' ? (c.type === 'money' ? 14 : String(v).length) : String(v ?? '').length;
        max = Math.max(max, len);
      });
      this.ws.getColumn(i + 1).width = Math.min(Math.max(max + 2, 8), 50);
    });
  }
}

/** Builds the file and downloads it as `<name>.xlsx`. */
export async function saveXlsx(wb: Workbook, name: string) {
  wb.worksheets.forEach((ws) => ws.properties && (ws.properties.defaultRowHeight = 16));
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = `${name}.xlsx`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
