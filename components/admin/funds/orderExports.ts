'use client';

import type { CellHookData } from 'jspdf-autotable';
import type { CampaignOrderItem, OrderLineItem } from '@/components/admin/types';
import { BRAND_SPONSOR, BRAND_TITLE } from '@/lib/brand';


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

function download(blob: Blob, filename: string) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(href);
}

function slug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'orders';
}

export const ORDER_STATUS_TEXT: Record<CampaignOrderItem['status'], string> = {
  pending: 'Unpaid',
  paid: 'In production',
  ready: 'Ready',
  claimed: 'Claimed',
  cancelled: 'Cancelled',
};

const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export function exportOrdersCsv(orders: CampaignOrderItem[], title: string) {
  const header = ['Reference', 'Status', 'Payment ref', 'Name', 'Chapter', 'Email', 'Phone', 'Drive', 'Items', 'Total', 'Ordered', 'Paid', 'Claimed', 'Notes'];
  const lines = orders.map((o) =>
    [
      o.reference_code,
      ORDER_STATUS_TEXT[o.status],
      o.payment_ref,
      o.brother_name,
      o.buyer_chapter,
      o.email,
      o.phone,
      o.campaign_name,
      itemsSummary(o),
      o.total_amount.toFixed(2),
      o.created_at?.slice(0, 10),
      o.paid_at?.slice(0, 10),
      o.claimed_at?.slice(0, 10),
      o.notes,
    ]
      .map(csvCell)
      .join(','),
  );
  download(new Blob(['﻿' + [header.join(','), ...lines].join('\n')], { type: 'text/csv' }), `${slug(title)}.csv`);
}

async function toDataUrl(src: string | null | undefined): Promise<string | null> {
  if (!src) return null;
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

const pdfMoney = (n: number) => `PHP ${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export type OrderSheetShow = { totals: boolean; list: boolean; contact: boolean; notes: boolean; signature: boolean };

export type OrderSheetOptions = {
  /** e.g. "Official Shirt Drive — Ready to claim" */
  title: string;
  /** Label/value pairs printed in the particulars block (Drive, Status, Period, ...). */
  details: [string, string][];
  orders: CampaignOrderItem[];
  totals: PickupRow[];
  show: OrderSheetShow;
  logoUrl?: string | null;
};

const MAROON: [number, number, number] = [115, 14, 27];

/** Minimal order list: small letterhead, one-line summary, light item-totals and orders tables, page numbers. */
export async function exportOrdersPdf(opts: OrderSheetOptions) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const logo = await toDataUrl(opts.logoUrl || '/logo.png');

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 44;
  const lastY = () => (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 0;

  // Letterhead: logo + chapter name + sponsor, thin rule
  let textX = M;
  if (logo) {
    try {
      const props = doc.getImageProperties(logo);
      const scale = Math.min(32 / props.width, 32 / props.height);
      doc.addImage(logo, logo.startsWith('data:image/png') ? 'PNG' : 'JPEG', M, 36, props.width * scale, props.height * scale);
      textX = M + 42;
    } catch {
      /* unsupported image: skip */
    }
  }
  doc.setTextColor(...MAROON).setFont('times', 'bold').setFontSize(12).text(BRAND_TITLE, textX, 50);
  doc.setTextColor(110).setFont('helvetica', 'normal').setFontSize(8).text(BRAND_SPONSOR, textX, 62);
  doc.setDrawColor(215).setLineWidth(0.6).line(M, 80, W - M, 80);

  // Title + one-line summary
  doc.setTextColor(20).setFont('helvetica', 'bold').setFontSize(15).text('Order list', M, 108);
  doc
    .setTextColor(110)
    .setFont('helvetica', 'normal')
    .setFontSize(8.5)
    .text(opts.details.map(([label, v]) => (label === 'Orders' ? `${v} orders` : v)).join(' · '), M, 122);

  const label = (text: string, at: number) => {
    doc.setTextColor(110).setFont('helvetica', 'bold').setFontSize(7.5).text(text.toUpperCase(), M, at);
    return at + 6;
  };
  const table = {
    theme: 'plain' as const,
    margin: { left: M, right: M, bottom: 48 },
    styles: { font: 'helvetica', fontSize: 8.5, textColor: 25, cellPadding: { top: 4, bottom: 4, left: 3, right: 3 } },
    headStyles: { textColor: 110, fontStyle: 'normal' as const, fontSize: 8 },
    didDrawCell: (data: { section: string; cell: { x: number; y: number; width: number; height: number } }) => {
      // Hairline under each row; darker under the header
      const { x, y, width, height } = data.cell;
      doc.setDrawColor(data.section === 'body' ? 235 : 185).setLineWidth(data.section === 'body' ? 0.5 : 0.7);
      doc.line(x, y + height, x + width, y + height);
    },
  };

  /** Right-align these columns in every row, header and footer included (columnStyles skip the header). */
  const rightAlign = (cols: number[]) => (data: CellHookData) => {
    if (cols.includes(data.column.index)) data.cell.styles.halign = 'right';
  };

  let y = 146;
  if (opts.show.totals && opts.totals.length) {
    autoTable(doc, {
      ...table,
      startY: label('Item totals', y),
      head: [['Item', 'Choice', 'Qty', 'Amount']],
      body: opts.totals.map((r) => [r.product, r.option ?? '—', String(r.quantity), pdfMoney(r.amount)]),
      foot: [['Total', '', String(opts.totals.reduce((s, r) => s + r.quantity, 0)), pdfMoney(opts.totals.reduce((s, r) => s + r.amount, 0))]],
      footStyles: { fontStyle: 'bold', textColor: 20 },
      didParseCell: rightAlign([2, 3]),
      columnStyles: { 2: { halign: 'right', cellWidth: 44 }, 3: { halign: 'right', cellWidth: 90 } },
    });
    y = lastY() + 26;
  }

  if (opts.show.list) {
    const sig = opts.show.signature;
    autoTable(doc, {
      ...table,
      startY: label('Orders', y),
      head: [['#', 'Ref', 'Buyer', 'Items', 'Total', 'Status', ...(sig ? ['Received by'] : [])]],
      body: opts.orders.map((o, i) => [
        String(i + 1),
        o.reference_code ?? `#${o.id}`,
        [o.brother_name, opts.show.contact ? [o.buyer_chapter, o.phone].filter(Boolean).join(' · ') : ''].filter(Boolean).join('\n'),
        o.items.map((it) => `${it.quantity}× ${itemLabel(it)}`).join('\n'),
        pdfMoney(o.total_amount),
        ORDER_STATUS_TEXT[o.status],
        ...(sig ? [''] : []),
      ]),
      styles: { ...table.styles, fontSize: 8, valign: 'top' },
      didParseCell: rightAlign([0, 4]),
      columnStyles: {
        0: { halign: 'right', cellWidth: 22, textColor: 140 },
        1: { cellWidth: 60 },
        4: { halign: 'right', cellWidth: 64 },
        5: { cellWidth: 64, cellPadding: { top: 4, bottom: 4, left: 12, right: 3 } },
        ...(sig ? { 6: { cellWidth: 78, minCellHeight: 24 } } : {}),
      },
    });
    const amount = opts.orders.reduce((s, o) => s + (o.status === 'cancelled' ? 0 : o.total_amount), 0);
    y = lastY() + 16;
    doc.setTextColor(20).setFont('helvetica', 'bold').setFontSize(9).text(`Total  ${pdfMoney(amount)}`, W - M, y, { align: 'right' });
  }

  // Page numbers
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setTextColor(150).setFont('helvetica', 'normal').setFontSize(7.5);
    doc.text(`${p} / ${pages}`, W - M, H - 24, { align: 'right' });
  }

  doc.save(`${slug(opts.title)}.pdf`);
}
