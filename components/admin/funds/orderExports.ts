'use client';

import type { CampaignOrderItem, OrderLineItem } from '@/components/admin/types';
import {
  type BuiltPdf,
  drawLetterhead,
  finishPdf,
  M,
  newPdf,
  pdfMoney,
  rightAlign,
  sectionLabel,
  tableBase,
} from '@/components/admin/print/pdfKit';

export const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function itemLabel(item: Pick<OrderLineItem, 'product_name' | 'option_value'>) {
  return item.option_value ? `${item.product_name} (${item.option_value})` : item.product_name;
}

export function itemsSummary(order: CampaignOrderItem) {
  return order.items.map((i) => `${i.quantity}× ${itemLabel(i)}`).join(', ');
}

export type PickupRow = { product: string; option: string | null; quantity: number; amount: number };

/** Totals per product + choice, for packing and claiming. Cancelled orders are skipped. */
export function pickupSummary(orders: CampaignOrderItem[]): PickupRow[] {
  const map = new Map<string, PickupRow>();
  for (const order of orders) {
    if (order.status === 'cancelled') continue;
    for (const item of order.items) {
      const key = `${item.product_name}::${item.option_value ?? ''}`;
      const row = map.get(key) ?? { product: item.product_name, option: item.option_value, quantity: 0, amount: 0 };
      row.quantity += item.quantity;
      row.amount += item.line_total;
      map.set(key, row);
    }
  }
  return [...map.values()].sort(
    (a, b) => a.product.localeCompare(b.product) || (a.option ?? '').localeCompare(b.option ?? '', undefined, { numeric: true }),
  );
}

export function download(blob: Blob, filename: string) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(href);
}

/** The one name for each order status, used on every admin screen, export and print. */
export const ORDER_STATUS_TEXT: Record<CampaignOrderItem['status'], string> = {
  pending: 'Unpaid',
  paid: 'In production',
  ready: 'Ready to claim',
  claimed: 'Claimed',
  cancelled: 'Cancelled',
};

export type OrderSheetShow = { contact: boolean; signature: boolean };

export type OrderSheetOptions = {
  /** e.g. "Official Shirt — Ready to claim" */
  title: string;
  /** Label/value pairs printed in the summary line (Fundraiser, Status, Orders, Date prepared). */
  details: [string, string][];
  orders: CampaignOrderItem[];
  show: OrderSheetShow;
};

/** Order list on the chapter letterhead with a light orders table. Returns the PDF for preview, print or download. */
export async function buildOrdersPdf(opts: OrderSheetOptions): Promise<BuiltPdf> {
  const { doc, autoTable, W, lastY } = await newPdf();
  const center = W / 2;
  let y = await drawLetterhead(doc);

  // Title, date, one-line summary
  y += 34;
  doc.setTextColor(0).setFont('times', 'bold').setFontSize(15).text('ORDER LIST', center, y, { align: 'center' });
  y += 28;
  const prepared = opts.details.find(([label]) => label === 'Date prepared')?.[1] ?? '';
  doc.setFont('times', 'normal').setFontSize(11.5).text(`Date: ${prepared}`, W - M, y, { align: 'right' });
  doc.text(
    opts.details
      .filter(([label]) => label !== 'Date prepared')
      .map(([label, v]) => (label === 'Orders' ? `${v} orders` : v))
      .join(' · '),
    M,
    y,
  );
  y += 28;

  const base = tableBase(doc);
  const sig = opts.show.signature;
  // One item on the sheet (the usual case: one fundraiser): the title already names it, so the column
  // shows just the choice (e.g. Size: "L × 1"). Mixed items keep their names.
  const lines = opts.orders.flatMap((o) => o.items);
  const oneItem = lines.length > 0 && lines.every((it) => it.product_name === lines[0].product_name);
  const choiceLabel = lines.find((it) => it.option_label)?.option_label?.trim();
  const itemsHead = oneItem ? choiceLabel || 'Qty' : 'Items';
  const itemText = (it: (typeof lines)[number]) =>
    oneItem ? (it.option_value ? `${it.option_value} × ${it.quantity}` : `× ${it.quantity}`) : `${it.quantity}× ${itemLabel(it)}`;
  // One status on the sheet (a filtered list): the summary line already says it, so skip the column.
  const statuses = new Set(opts.orders.map((o) => o.status));
  const summaryStatus = opts.details.find(([label]) => label === 'Status')?.[1];
  const showStatus = !(statuses.size === 1 && summaryStatus === ORDER_STATUS_TEXT[[...statuses][0]]);
  const sigCol = showStatus ? 6 : 5;
  autoTable(doc, {
    ...base,
    startY: sectionLabel(doc, 'Orders', y),
    head: [['#', 'Ref', 'Name', itemsHead, 'Total', ...(showStatus ? ['Status'] : []), ...(sig ? ['Received by'] : [])]],
    body: opts.orders.length
      ? opts.orders.map((o, i) => [
          String(i + 1),
          o.reference_code ?? `#${o.id}`,
          [o.brother_name, opts.show.contact ? [o.buyer_chapter, o.phone].filter(Boolean).join(' · ') : ''].filter(Boolean).join('\n'),
          o.items.map(itemText).join('\n'),
          pdfMoney(o.total_amount),
          ...(showStatus ? [ORDER_STATUS_TEXT[o.status]] : []),
          ...(sig ? [''] : []),
        ])
      : [['', '', 'No orders match these filters.', '', '', ...(showStatus ? [''] : []), ...(sig ? [''] : [])]],
    styles: { ...base.styles, fontSize: 8.5, valign: 'top' },
    didParseCell: rightAlign([0, 4]),
    columnStyles: {
      0: { halign: 'right', cellWidth: 22, textColor: 140 },
      1: { cellWidth: 58 },
      3: { cellWidth: 'auto' },
      4: { halign: 'right', cellWidth: 62 },
      ...(showStatus ? { 5: { cellWidth: 66, cellPadding: { top: 4, bottom: 4, left: 10, right: 3 } } } : {}),
      ...(sig ? { [sigCol]: { cellWidth: 76, minCellHeight: 24, cellPadding: { top: 4, bottom: 4, left: 12, right: 3 } } } : {}),
    },
  });
  const amount = opts.orders.reduce((s, o) => s + (o.status === 'cancelled' ? 0 : o.total_amount), 0);
  y = lastY() + 16;
  doc.setTextColor(20).setFont('times', 'bold').setFontSize(11).text(`Total  ${pdfMoney(amount)}`, W - M, y, { align: 'right' });

  return finishPdf(doc, opts.title);
}
