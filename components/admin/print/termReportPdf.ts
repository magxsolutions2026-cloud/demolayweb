import { sortOfficersByRank } from '@/lib/officerRank';
import type { TermReportDto } from '@/components/admin/sections/termTypes';
import { type BuiltPdf, drawLetterhead, finishPdf, M, newPdf, pdfMoney, rightAlign, sectionLabel, tableBase } from './pdfKit';

function day(key: string) {
  const [y, m, d] = key.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/** Term report on the chapter letterhead: finances, officers, outstanding officers, highlights, signatures. */
export async function buildTermReportPdf(report: TermReportDto): Promise<BuiltPdf> {
  const { doc, autoTable, W, H, lastY } = await newPdf();
  const center = W / 2;
  const f = report.finances;
  const officers = sortOfficersByRank(report.officers);
  const outstanding = officers.filter((o) => o.is_outstanding);
  const closed = report.status === 'closed';
  const turnover = closed ? report.turnover_amount ?? f.ending : f.ending;
  const signer = (position: string) => officers.find((o) => o.position.trim().toLowerCase() === position)?.name ?? '';
  const base = tableBase(doc);
  const textWidth = W - 2 * M;

  /** Starts a new page when `need` points will not fit above the bottom margin. */
  const room = (y: number, need: number) => {
    if (y + need <= H - 60) return y;
    doc.addPage();
    return M;
  };

  let y = await drawLetterhead(doc);
  y += 34;
  doc.setTextColor(0).setFont('times', 'bold').setFontSize(15).text('TERM REPORT', center, y, { align: 'center' });
  y += 18;
  doc.setFont('times', 'normal').setFontSize(11.5).text(`${report.title} · ${day(report.start_date)} – ${day(report.end_date)}`, center, y, {
    align: 'center',
  });
  y += 30;

  // I. Financial summary
  const indent = (label: string, total: number) => [{ content: label, styles: { cellPadding: { top: 3, bottom: 3, left: 22, right: 3 }, textColor: 90 } }, { content: pdfMoney(total), styles: { textColor: 90 } }];
  const bold = (label: string, value: string) => [
    { content: label, styles: { fontStyle: 'bold' as const } },
    { content: value, styles: { fontStyle: 'bold' as const } },
  ];
  autoTable(doc, {
    ...base,
    startY: sectionLabel(doc, 'I. Financial Summary', y),
    body: [
      ['Fund received from the previous term', pdfMoney(f.opening)],
      ['Add: Income during the term', pdfMoney(f.income)],
      ...f.incomeBySource.map((r) => indent(r.label, r.total)),
      ['Less: Expenses during the term', `(${pdfMoney(f.expenses)})`],
      ...f.expensesByCategory.map((r) => indent(r.label, r.total)),
      bold('Ending balance', pdfMoney(f.ending)),
      bold(closed ? 'Fund turned over to the next term' : 'Fund to be turned over (term still open)', pdfMoney(turnover)),
    ],
    didParseCell: rightAlign([1]),
    columnStyles: { 1: { cellWidth: 130 } },
  });
  y = lastY() + 8;
  if (closed && report.turnover_note) {
    doc.setTextColor(40).setFont('times', 'italic').setFontSize(10.5);
    const lines = doc.splitTextToSize(`Note: ${report.turnover_note}`, textWidth);
    y = room(y + 10, lines.length * 13);
    doc.text(lines, M, y);
    y += lines.length * 13;
  }

  // II. Officers
  y = room(y + 22, 60);
  autoTable(doc, {
    ...base,
    startY: sectionLabel(doc, 'II. Officers of the Term', y),
    head: [['Position', 'Name']],
    body: officers.length ? officers.map((o) => [o.position, `${o.name}${o.is_outstanding ? '  (Outstanding)' : ''}`]) : [['None recorded.', '']],
    columnStyles: { 0: { cellWidth: 170 }, 1: { fontStyle: 'bold' } },
  });
  y = lastY();

  // III. Outstanding officers
  y = room(y + 30, 40);
  y = sectionLabel(doc, 'III. Outstanding Officers', y) + 14;
  doc.setTextColor(25).setFontSize(10.5);
  if (!outstanding.length) {
    doc.setFont('times', 'italic').text('None recorded.', M, y);
    y += 14;
  }
  for (const o of outstanding) {
    const lines = doc.splitTextToSize(`${o.name}, ${o.position}${o.citation ? ` — ${o.citation}` : ''}`, textWidth);
    y = room(y, lines.length * 13 + 6);
    doc.setFont('times', 'normal').text(lines, M, y);
    y += lines.length * 13 + 6;
  }

  // IV. Highlights
  y = room(y + 20, 40);
  y = sectionLabel(doc, 'IV. Highlights and Accomplishments', y) + 14;
  const highlights = report.highlights?.trim();
  doc.setTextColor(25).setFont('times', highlights ? 'normal' : 'italic').setFontSize(10.5);
  for (const line of doc.splitTextToSize(highlights || 'None recorded.', textWidth) as string[]) {
    y = room(y, 14);
    doc.text(line, M, y);
    y += 14;
  }

  // Signatures
  y = room(y + 56, 70);
  const colW = (textWidth - 2 * 30) / 3;
  [
    [signer('master councilor'), 'Master Councilor'],
    [signer('treasurer'), 'Treasurer'],
    ['', 'Chapter Advisor'],
  ].forEach(([name, role], i) => {
    const x = M + i * (colW + 30);
    const mid = x + colW / 2;
    if (name) doc.setTextColor(0).setFont('times', 'bold').setFontSize(10.5).text(name, mid, y, { align: 'center' });
    doc.setDrawColor(0).setLineWidth(0.6).line(x, y + 6, x + colW, y + 6);
    doc.setTextColor(25).setFont('times', 'normal').setFontSize(10).text(role, mid, y + 19, { align: 'center' });
  });

  y = room(y + 50, 16);
  doc.setTextColor(120).setFont('times', 'normal').setFontSize(9);
  doc.text(`Prepared ${day(new Date().toISOString())} · Amounts from the chapter Funds ledger.`, center, y, { align: 'center' });

  return finishPdf(doc, `term-report-${report.title}`);
}
