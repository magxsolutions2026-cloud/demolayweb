'use client';

import type { CampaignOrderItem, OrderLineItem } from '@/components/admin/types';

const PDF_TITLE = 'T. Deleon Chapter Order of Demolay';
const PDF_SPONSOR = 'Sponsored By : Isabela Masonic Lodge No. 60 Of free And Accepted Mason';
const SPONSOR_LOGO = '/isabela-masonic-lodge-60-logo.jpg';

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

const STATUS_TEXT: Record<CampaignOrderItem['status'], string> = {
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
      STATUS_TEXT[o.status],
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

/** Printable order list: header with logos, pickup summary, then every order. */
export async function exportOrdersPdf(orders: CampaignOrderItem[], title: string, logoUrl?: string | null) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const [chapterLogo, sponsorLogo] = await Promise.all([toDataUrl(logoUrl || '/logo.png'), toDataUrl(SPONSOR_LOGO)]);

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const drawLogo = (data: string | null, x: number) => {
    if (!data) return;
    try {
      const props = doc.getImageProperties(data);
      const scale = Math.min(44 / props.width, 44 / props.height);
      doc.addImage(data, data.startsWith('data:image/png') ? 'PNG' : 'JPEG', x, 30, props.width * scale, props.height * scale);
    } catch {
      /* unsupported image: skip */
    }
  };

  drawLogo(chapterLogo, 42);
  drawLogo(sponsorLogo, pageWidth - 86);
  doc.setFont('times', 'bold').setFontSize(15).text(PDF_TITLE, pageWidth / 2, 46, { align: 'center' });
  doc.setFont('helvetica', 'normal').setFontSize(8.5).text(PDF_SPONSOR, pageWidth / 2, 60, { align: 'center' });
  doc.setFont('helvetica', 'bold').setFontSize(11).text(title.toUpperCase(), pageWidth / 2, 84, { align: 'center' });
  doc
    .setFont('helvetica', 'normal')
    .setFontSize(8)
    .text(`Generated ${new Date().toLocaleString('en-PH')} · ${orders.length} orders`, pageWidth / 2, 97, { align: 'center' });

  const pickup = pickupSummary(orders);
  autoTable(doc, {
    startY: 112,
    head: [['Item', 'Choice', 'Qty', 'Amount']],
    body: pickup.map((r) => [r.product, r.option ?? '—', String(r.quantity), pdfMoney(r.amount)]),
    foot: [['Total', '', String(pickup.reduce((n, r) => n + r.quantity, 0)), pdfMoney(pickup.reduce((n, r) => n + r.amount, 0))]],
    theme: 'grid',
    styles: { fontSize: 8.5 },
    headStyles: { fillColor: [115, 14, 27] },
    footStyles: { fillColor: [240, 240, 240], textColor: 20 },
  });

  const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 140;
  autoTable(doc, {
    startY: lastY + 18,
    head: [['Ref', 'Name', 'Items', 'Total', 'Status', 'Claimed']],
    body: orders.map((o) => [
      o.reference_code ?? `#${o.id}`,
      [o.brother_name, o.buyer_chapter, o.phone].filter(Boolean).join('\n'),
      o.items.map((i) => `${i.quantity}× ${itemLabel(i)}`).join('\n'),
      pdfMoney(o.total_amount),
      STATUS_TEXT[o.status].toUpperCase(),
      '',
    ]),
    theme: 'grid',
    styles: { fontSize: 8, valign: 'middle' },
    headStyles: { fillColor: [115, 14, 27] },
    columnStyles: { 0: { cellWidth: 62 }, 3: { cellWidth: 70, halign: 'right' }, 4: { cellWidth: 56 }, 5: { cellWidth: 50 } },
  });

  doc.save(`${slug(title)}.pdf`);
}
