import { type BuiltPdf, drawLetterhead, finishPdf, M, newPdf, pdfMoney, rightAlign, sectionLabel, tableBase } from './pdfKit';

export type FundraiserReportData = {
  campaign: {
    id: number;
    name: string;
    status: string;
    campaign_type: string;
    start_date: string;
    end_date: string;
    goal_amount: number;
    raised: number;
    expenses: number;
  };
  contributions: Array<{ id: number; title: string; amount: number | string; source_date: string }>;
  sales: Array<{ product_name: string; option_value: string | null; qty: number; amount: number }>;
  paidOrderCount: number;
  unpaid: { count: number; amount: number };
  expenses: Array<{ id: number; title: string; category: string; disbursement_date: string; amount: number | string }>;
};

const day = (v: string) =>
  new Date(`${String(v).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const num = (v: unknown) => Number(v) || 0;
const STATUS: Record<string, string> = { draft: 'Draft', active: 'Active', completed: 'Completed' };

/**
 * One fundraiser on the chapter letterhead: income (paid orders + other income), itemized expenses,
 * and the profit. Signers come from the current officers when known.
 */
export async function buildFundraiserReportPdf(
  data: FundraiserReportData,
  signers: { treasurer?: string; masterCouncilor?: string } = {},
): Promise<BuiltPdf> {
  const { doc, autoTable, W, H, lastY } = await newPdf();
  const center = W / 2;
  const base = tableBase(doc);
  const { campaign, sales, contributions, expenses, unpaid } = data;

  const salesTotal = sales.reduce((n, s) => n + num(s.amount), 0);
  const itemsSold = sales.reduce((n, s) => n + num(s.qty), 0);
  const otherIncome = contributions.reduce((n, c) => n + num(c.amount), 0);
  const income = salesTotal + otherIncome;
  const spent = expenses.reduce((n, e) => n + num(e.amount), 0);
  const profit = income - spent;
  const goal = num(campaign.goal_amount);

  const room = (y: number, need: number) => {
    if (y + need <= H - 60) return y;
    doc.addPage();
    return M;
  };

  let y = await drawLetterhead(doc);
  y += 34;
  doc.setTextColor(0).setFont('times', 'bold').setFontSize(15).text('FUNDRAISER REPORT', center, y, { align: 'center' });
  y += 18;
  doc.setFont('times', 'bold').setFontSize(12).text(campaign.name, center, y, { align: 'center', maxWidth: W - 2 * M });
  y += 15;
  doc
    .setTextColor(70)
    .setFont('times', 'italic')
    .setFontSize(10.5)
    .text(`Orders ${day(campaign.start_date)} – ${day(campaign.end_date)} · ${STATUS[campaign.status] ?? campaign.status}`, center, y, {
      align: 'center',
    });
  y += 30;

  // I. Summary
  const bold = (label: string, value: string, color?: [number, number, number]) => [
    { content: label, styles: { fontStyle: 'bold' as const } },
    { content: value, styles: { fontStyle: 'bold' as const, ...(color ? { textColor: color } : {}) } },
  ];
  const isSale = campaign.campaign_type === 'sale';
  autoTable(doc, {
    ...base,
    startY: sectionLabel(doc, 'I. Summary', y),
    body: [
      ...(isSale
        ? [[`Income from paid orders (${data.paidOrderCount} ${data.paidOrderCount === 1 ? 'order' : 'orders'})`, pdfMoney(salesTotal)]]
        : []),
      // A sale with no other income: the paid-orders line already is the total.
      ...(isSale && otherIncome === 0
        ? []
        : [[isSale ? 'Other income' : 'Donations and other income', pdfMoney(otherIncome)], bold('Total income', pdfMoney(income))]),
      ['Less: Expenses', `(${pdfMoney(spent)})`],
      bold(profit >= 0 ? 'PROFIT' : 'LOSS', pdfMoney(Math.abs(profit)), profit >= 0 ? [20, 110, 50] : [160, 30, 40]),
      ...(goal > 0 ? [['Goal', `${pdfMoney(goal)} (${Math.round((income / goal) * 100)}% reached)`]] : []),
    ],
    columnStyles: { 1: { halign: 'right', cellWidth: 190 } },
  });
  y = lastY();

  const note = (text: string) => {
    y = room(y + 14, 14);
    doc.setTextColor(120).setFont('times', 'italic').setFontSize(9).text(text, M, y);
  };

  // II. Sales by item
  if (isSale) {
    autoTable(doc, {
      ...base,
      startY: sectionLabel(doc, 'II. Sales by item', room(y + 26, 60)),
      head: [['Item', 'Qty', 'Amount']],
      body: sales.length
        ? sales.map((s) => [s.option_value ? `${s.product_name} — ${s.option_value}` : s.product_name, String(s.qty), pdfMoney(num(s.amount))])
        : [[{ content: 'No paid orders yet.', colSpan: 3, styles: { textColor: 140, fontStyle: 'italic' as const } }]],
      foot: [[{ content: 'Total', styles: { fontStyle: 'bold' as const } }, String(itemsSold), { content: pdfMoney(salesTotal), styles: { fontStyle: 'bold' as const } }]],
      footStyles: { textColor: 25 },
      didParseCell: rightAlign([1, 2]),
      columnStyles: { 1: { cellWidth: 60 }, 2: { cellWidth: 110 } },
    });
    y = lastY();
    if (unpaid.count > 0) {
      note(`${unpaid.count} unpaid ${unpaid.count === 1 ? 'order' : 'orders'} (${pdfMoney(unpaid.amount)}) not counted until paid.`);
    }
  }

  // III. Other income
  if (contributions.length) {
    autoTable(doc, {
      ...base,
      startY: sectionLabel(doc, `${isSale ? 'III' : 'II'}. ${isSale ? 'Other income' : 'Income'}`, room(y + 26, 60)),
      head: [['Date', 'Title', 'Amount']],
      body: contributions.map((c) => [day(c.source_date), c.title, pdfMoney(num(c.amount))]),
      foot: [[{ content: 'Total', colSpan: 2, styles: { fontStyle: 'bold' as const } }, { content: pdfMoney(otherIncome), styles: { fontStyle: 'bold' as const } }]],
      footStyles: { textColor: 25 },
      didParseCell: rightAlign([2]),
      columnStyles: { 0: { cellWidth: 120 }, 2: { cellWidth: 110 } },
    });
    y = lastY();
  }

  // IV. Expenses
  const expNo = isSale ? (contributions.length ? 'IV' : 'III') : contributions.length ? 'III' : 'II';
  autoTable(doc, {
    ...base,
    startY: sectionLabel(doc, `${expNo}. Expenses`, room(y + 26, 60)),
    head: [['#', 'Date', 'Title', 'Category', 'Amount']],
    body: expenses.length
      ? expenses.map((e, i) => [String(i + 1), day(e.disbursement_date), e.title, e.category, pdfMoney(num(e.amount))])
      : [[{ content: 'No expenses recorded for this fundraiser.', colSpan: 5, styles: { textColor: 140, fontStyle: 'italic' as const } }]],
    foot: [[{ content: 'Total expenses', colSpan: 4, styles: { fontStyle: 'bold' as const } }, { content: pdfMoney(spent), styles: { fontStyle: 'bold' as const } }]],
    footStyles: { textColor: 25 },
    didParseCell: rightAlign([0, 4]),
    columnStyles: { 0: { cellWidth: 22, textColor: 140 }, 1: { cellWidth: 110 }, 4: { cellWidth: 100 } },
  });
  y = lastY();

  // Signatures
  y = room(y + 60, 70);
  const gap = 40;
  const colW = (W - 2 * M - gap) / 2;
  [
    ['Prepared by', signers.treasurer ?? '', 'Treasurer'],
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
    .text(`Prepared ${day(new Date().toISOString())} · Amounts from the chapter Funds ledger.`, center, y, { align: 'center' });

  return finishPdf(doc, `fundraiser-report-${campaign.name}`);
}
