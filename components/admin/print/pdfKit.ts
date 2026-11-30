import type { jsPDF as JsPdf } from 'jspdf';
import type { CellHookData, UserOptions } from 'jspdf-autotable';
import { BRAND_SPONSOR, BRAND_TITLE } from '@/lib/brand';

/** Shared jsPDF building blocks for every printable admin sheet (letterhead, tables, page numbers). */

export type PdfDoc = JsPdf;
export type BuiltPdf = { blob: Blob; name: string };

export const MAROON: [number, number, number] = [115, 14, 27];
export const GOLD: [number, number, number] = [212, 175, 55];
/** Gold dark enough to read as text on white. */
export const GOLD_DARK: [number, number, number] = [150, 118, 24];
/** Page margin in points. */
export const M = 56;

/** Times has no peso sign, so PDFs spell out PHP. */
export const pdfMoney = (n: number) => `PHP ${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function slug(value: string, fallback = 'report') {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || fallback;
}

async function toDataUrl(src: string): Promise<string | null> {
  try {
    const res = await fetch(src, { cache: 'force-cache' });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** Loads jsPDF and autotable on demand and starts an A4 portrait document. */
export async function newPdf() {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const lastY = () => (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 0;
  return { doc, autoTable, W, H, lastY };
}

/**
 * Chapter letterhead, same as the parent consent form: DeMolay and lodge logos, chapter name,
 * sponsor line, maroon and gold rules. Returns the y just below the rules.
 */
export async function drawLetterhead(doc: PdfDoc) {
  const [demolay, lodge] = await Promise.all([toDataUrl('/icon-192.png'), toDataUrl('/isabela-masonic-lodge-60-logo.jpg')]);
  const W = doc.internal.pageSize.getWidth();
  const center = W / 2;
  const size = 66;
  const top = 40;
  const logo = (data: string | null, x: number) => {
    if (!data) return;
    try {
      doc.addImage(data, data.startsWith('data:image/png') ? 'PNG' : 'JPEG', x, top, size, size);
    } catch {
      /* unsupported image: skip */
    }
  };
  logo(demolay, M);
  logo(lodge, W - M - size);
  doc.setTextColor(...MAROON).setFont('times', 'bold').setFontSize(17).text(BRAND_TITLE, center, top + 26, { align: 'center' });
  doc.setTextColor(40).setFont('times', 'italic').setFontSize(10.5);
  doc.text(doc.splitTextToSize(BRAND_SPONSOR, W - 2 * M - size * 2 - 24), center, top + 44, { align: 'center' });

  const y = top + size + 16;
  doc.setDrawColor(...MAROON).setLineWidth(1.6).line(M, y, W - M, y);
  doc.setDrawColor(...GOLD).setLineWidth(0.6).line(M, y + 3.5, W - M, y + 3.5);
  return y + 4;
}

/** Maroon uppercase section label; returns the y to start the content under it. */
export function sectionLabel(doc: PdfDoc, text: string, y: number) {
  doc.setTextColor(...MAROON).setFont('times', 'bold').setFontSize(11).text(text.toUpperCase(), M, y);
  return y + 6;
}

/** Light table style: Times, hairline under each row, darker under the header. */
export function tableBase(doc: PdfDoc): Partial<UserOptions> {
  return {
    theme: 'plain',
    margin: { left: M, right: M, top: M, bottom: 48 },
    styles: { font: 'times', fontSize: 10, textColor: 25, cellPadding: { top: 4, bottom: 4, left: 3, right: 3 } },
    headStyles: { textColor: 60, fontStyle: 'bold', fontSize: 9.5 },
    didDrawCell: (data) => {
      const { x, y, width, height } = data.cell;
      doc.setDrawColor(data.section === 'body' ? 235 : 185).setLineWidth(data.section === 'body' ? 0.5 : 0.7);
      doc.line(x, y + height, x + width, y + height);
    },
  };
}

/** Right-align these columns in every row, header included (columnStyles skip the header). */
export const rightAlign = (cols: number[]) => (data: CellHookData) => {
  if (cols.includes(data.column.index)) data.cell.styles.halign = 'right';
};

/** Adds "n / total" to every page and returns the finished file. */
export function finishPdf(doc: PdfDoc, name: string): BuiltPdf {
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setTextColor(150).setFont('times', 'normal').setFontSize(9);
    doc.text(`${p} / ${pages}`, W - M, H - 24, { align: 'right' });
  }
  return { blob: doc.output('blob'), name: `${slug(name)}.pdf` };
}
