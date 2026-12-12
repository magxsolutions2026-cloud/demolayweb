import type { ConclaveItem, RegistrationItem } from '@/components/admin/conclaves/types';
import { KIND_LABEL, LEVEL_LABEL, STATUS_LABEL } from '@/components/admin/conclaves/types';
import { type BuiltPdf, drawLetterhead, finishPdf, M, MAROON, newPdf, pdfMoney, rightAlign, sectionLabel, tableBase } from './pdfKit';

const day = (v: string) =>
  new Date(`${String(v).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/**
 * Conclave delegate list on the chapter letterhead: a summary per chapter, then each chapter's
 * delegates with a signature column for the registration desk. Signers come from the current officers.
 */
export async function buildConclaveDelegatesPdf(
  conclave: ConclaveItem,
  regs: RegistrationItem[],
  signers: { scribe?: string; masterCouncilor?: string } = {},
): Promise<BuiltPdf> {
  const { doc, autoTable, W, H, lastY } = await newPdf();
  const center = W / 2;
  const base = tableBase(doc);
  const delegates = regs.reduce((n, r) => n + r.delegates.length, 0);
  const total = regs.reduce((n, r) => n + r.total_amount, 0);
  const paid = regs.filter((r) => r.status === 'paid').reduce((n, r) => n + r.total_amount, 0);

  const room = (y: number, need: number) => {
    if (y + need <= H - 60) return y;
    doc.addPage();
    return M;
  };

  let y = await drawLetterhead(doc);
  y += 34;
  doc.setTextColor(0).setFont('times', 'bold').setFontSize(15).text('CONCLAVE DELEGATES', center, y, { align: 'center' });
  y += 18;
  doc.setFont('times', 'bold').setFontSize(12).text(conclave.name, center, y, { align: 'center', maxWidth: W - 2 * M });
  y += 15;
  const dates = conclave.end_date !== conclave.start_date ? `${day(conclave.start_date)} – ${day(conclave.end_date)}` : day(conclave.start_date);
  doc
    .setTextColor(70)
    .setFont('times', 'italic')
    .setFontSize(10.5)
    .text([LEVEL_LABEL[conclave.level], conclave.venue, dates].filter(Boolean).join(' · '), center, y, { align: 'center', maxWidth: W - 2 * M });
  y += 30;

  // I. Summary by chapter
  const bold = { fontStyle: 'bold' as const };
  autoTable(doc, {
    ...base,
    startY: sectionLabel(doc, 'I. Summary', y),
    head: [['#', 'Chapter', 'Reference', 'Type', 'Status', 'Delegates', 'Amount']],
    body: regs.length
      ? regs.map((r, i) => [String(i + 1), r.chapter_name, r.reference_code, KIND_LABEL[r.kind], STATUS_LABEL[r.status], String(r.delegates.length), pdfMoney(r.total_amount)])
      : [[{ content: 'No registrations yet.', colSpan: 7, styles: { textColor: 140, fontStyle: 'italic' as const } }]],
    foot: [
      [
        { content: `${regs.length} ${regs.length === 1 ? 'chapter' : 'chapters'}`, colSpan: 5, styles: bold },
        { content: String(delegates), styles: bold },
        { content: pdfMoney(total), styles: bold },
      ],
      [{ content: 'Paid', colSpan: 6 }, pdfMoney(paid)],
      [{ content: 'Unpaid', colSpan: 6 }, pdfMoney(total - paid)],
    ],
    footStyles: { textColor: 25, fontStyle: 'normal' },
    didParseCell: rightAlign([0, 5, 6]),
    columnStyles: { 0: { cellWidth: 22, textColor: 140 }, 2: { cellWidth: 66 }, 3: { cellWidth: 58 }, 4: { cellWidth: 50 }, 5: { cellWidth: 52 }, 6: { cellWidth: 86 } },
  });
  y = lastY();

  // II. Delegates per chapter, with a signature column
  if (regs.length) {
    y = room(y + 30, 80);
    sectionLabel(doc, 'II. Delegates', y);
    y += 8;
    regs.forEach((r) => {
      y = room(y + 18, 70);
      doc.setTextColor(...MAROON).setFont('times', 'bold').setFontSize(11).text(r.chapter_name, M, y, { maxWidth: W - 2 * M - 200 });
      doc
        .setTextColor(100)
        .setFont('times', 'italic')
        .setFontSize(9.5)
        .text(`${r.reference_code} · ${KIND_LABEL[r.kind]} · ${STATUS_LABEL[r.status]} · ${pdfMoney(r.total_amount)}`, W - M, y, { align: 'right' });
      autoTable(doc, {
        ...base,
        startY: y + 6,
        head: [['#', 'Name', 'Signature']],
        body: r.delegates.map((d, i) => [String(i + 1), d.full_name, '']),
        styles: { ...base.styles, minCellHeight: 22, valign: 'bottom' },
        didParseCell: rightAlign([0]),
        columnStyles: { 0: { cellWidth: 22, textColor: 140 }, 2: { cellWidth: 190 } },
      });
      y = lastY();
    });
  }

  // Signatures
  y = room(y + 60, 70);
  const gap = 40;
  const colW = (W - 2 * M - gap) / 2;
  [
    ['Prepared by', signers.scribe ?? '', 'Scribe'],
    ['Noted by', signers.masterCouncilor ?? '', 'Master Councilor'],
  ].forEach(([lead, name, role], i) => {
    const x = M + i * (colW + gap);
    const mid = x + colW / 2;
    doc.setTextColor(90).setFont('times', 'normal').setFontSize(9.5).text(lead, x, y - 22);
    if (name) doc.setTextColor(0).setFont('times', 'bold').setFontSize(10.5).text(name, mid, y, { align: 'center' });
    doc.setDrawColor(0).setLineWidth(0.6).line(x, y + 6, x + colW, y + 6);
    doc.setTextColor(25).setFont('times', 'normal').setFontSize(10).text(role, mid, y + 19, { align: 'center' });
  });

  y = room(y + 48, 16);
  doc
    .setTextColor(120)
    .setFont('times', 'normal')
    .setFontSize(9)
    .text(`Prepared ${day(new Date().toISOString())} · ${regs.length} chapters · ${delegates} delegates`, center, y, { align: 'center' });

  return finishPdf(doc, `${conclave.slug}-delegates`);
}
