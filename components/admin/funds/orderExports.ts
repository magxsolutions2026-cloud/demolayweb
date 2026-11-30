'use client';

import type { CampaignOrderItem, OrderLineItem } from '@/components/admin/types';
import { BRAND_SPONSOR, BRAND_TITLE } from '@/lib/brand';
import { LODGE_ADDRESS } from '@/lib/lodgeLocation';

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
  signers: { masterCouncilor: string; treasurer: string };
  logoUrl?: string | null;
};

const MAROON: [number, number, number] = [115, 14, 27];

/** Formal order list on the chapter letterhead, with particulars, totals, orders, signatories and page numbers. */
export async function exportOrdersPdf(opts: OrderSheetOptions) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const [chapterLogo, sponsorLogo] = await Promise.all([toDataUrl(opts.logoUrl || '/logo.png'), toDataUrl(SPONSOR_LOGO)]);

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 42;
  const lastY = () => (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 0;
  const drawLogo = (data: string | null, x: number) => {
    if (!data) return;
    try {
      const props = doc.getImageProperties(data);
      const scale = Math.min(54 / props.width, 54 / props.height);
      doc.addImage(data, data.startsWith('data:image/png') ? 'PNG' : 'JPEG', x, 30, props.width * scale, props.height * scale);
    } catch {
      /* unsupported image: skip */
    }
  };

  // Letterhead
  drawLogo(chapterLogo, M);
  drawLogo(sponsorLogo, W - M - 54);
  doc.setTextColor(...MAROON).setFont('times', 'bold').setFontSize(16).text(BRAND_TITLE, W / 2, 50, { align: 'center' });
  doc.setTextColor(40).setFont('times', 'italic').setFontSize(9).text(BRAND_SPONSOR, W / 2, 64, { align: 'center' });
  doc.setTextColor(90).setFont('times', 'normal').setFontSize(8.5).text(LODGE_ADDRESS, W / 2, 76, { align: 'center' });
  doc.setDrawColor(...MAROON).setLineWidth(1.6).line(M, 94, W - M, 94);
  doc.setLineWidth(0.5).line(M, 97.5, W - M, 97.5);

  // Title
  doc.setTextColor(20).setFont('times', 'bold').setFontSize(14).text('ORDER LIST', W / 2, 124, { align: 'center' });
  doc.setFont('times', 'normal').setFontSize(10.5).text(opts.title, W / 2, 139, { align: 'center' });

  // Particulars (two columns)
  let y = 162;
  const half = Math.ceil(opts.details.length / 2);
  opts.details.forEach(([label, value], i) => {
    const col = i < half ? 0 : 1;
    const row = col === 0 ? i : i - half;
    const x = M + col * ((W - 2 * M) / 2);
    doc.setFont('times', 'bold').setFontSize(9.5).text(`${label}:`, x, y + row * 14);
    doc.setFont('times', 'normal').text(value, x + 78, y + row * 14);
  });
  y += half * 14 + 8;

  const head = { fillColor: MAROON, textColor: 255, fontStyle: 'bold' as const, font: 'times' };
  const base = { font: 'times', fontSize: 9, cellPadding: 4, lineColor: [200, 200, 200] as [number, number, number], lineWidth: 0.4 };
  const section = (label: string, at: number) => {
    doc.setTextColor(...MAROON).setFont('times', 'bold').setFontSize(11).text(label, M, at);
    doc.setTextColor(20);
    return at + 6;
  };
  let n = 0;
  const numeral = () => ['I', 'II', 'III', 'IV'][n++];

  if (opts.show.totals && opts.totals.length) {
    autoTable(doc, {
      startY: section(`${numeral()}. ITEM TOTALS`, y + 6),
      margin: { left: M, right: M },
      head: [['Item', 'Choice', 'Qty', 'Amount']],
      body: opts.totals.map((r) => [r.product, r.option ?? '—', String(r.quantity), pdfMoney(r.amount)]),
      foot: [['Total', '', String(opts.totals.reduce((s, r) => s + r.quantity, 0)), pdfMoney(opts.totals.reduce((s, r) => s + r.amount, 0))]],
      theme: 'grid',
      styles: base,
      headStyles: head,
      footStyles: { fillColor: [242, 238, 232], textColor: 20, fontStyle: 'bold', font: 'times' },
      columnStyles: { 2: { halign: 'right', cellWidth: 50 }, 3: { halign: 'right', cellWidth: 90 } },
    });
    y = lastY() + 22;
  }

  if (opts.show.list) {
    const headRow = ['No.', 'Ref', 'Buyer', 'Items', 'Total', 'Status', ...(opts.show.signature ? ['Received by'] : [])];
    autoTable(doc, {
      startY: section(`${numeral()}. ORDERS`, y),
      margin: { left: M, right: M, bottom: 50 },
      head: [headRow],
      body: opts.orders.map((o, i) => [
        String(i + 1),
        o.reference_code ?? `#${o.id}`,
        [
          o.brother_name,
          opts.show.contact ? [o.buyer_chapter, o.phone].filter(Boolean).join(' · ') : '',
          opts.show.notes && o.notes ? `"${o.notes}"` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        o.items.map((it) => `${it.quantity}× ${itemLabel(it)}`).join('\n'),
        pdfMoney(o.total_amount),
        ORDER_STATUS_TEXT[o.status],
        ...(opts.show.signature ? [''] : []),
      ]),
      theme: 'grid',
      styles: { ...base, fontSize: 8.5, valign: 'top' },
      headStyles: head,
      alternateRowStyles: { fillColor: [250, 248, 245] },
      columnStyles: {
        0: { halign: 'right', cellWidth: 26 },
        1: { cellWidth: 62 },
        4: { halign: 'right', cellWidth: 66 },
        5: { cellWidth: 58 },
        ...(opts.show.signature ? { 6: { cellWidth: 80, minCellHeight: 24 } } : {}),
      },
    });
    y = lastY() + 22;
  }

  // Summary line
  const active = opts.orders.filter((o) => o.status !== 'cancelled');
  doc
    .setFont('times', 'italic')
    .setFontSize(9.5)
    .text(
      `Total of ${opts.orders.length} order(s); amount (excluding cancelled): ${pdfMoney(active.reduce((s, o) => s + o.total_amount, 0))}.`,
      M,
      y,
    );
  y += 20;

  // Signatories
  if (y > H - 130) {
    doc.addPage();
    y = 70;
  }
  const signers: [string, string, string][] = [
    ['Prepared by:', opts.signers.treasurer, 'Treasurer'],
    ['Noted by:', opts.signers.masterCouncilor, 'Master Councilor'],
    ['Approved by:', '', 'Chapter Advisor'],
  ];
  const colW = (W - 2 * M) / 3;
  signers.forEach(([label, name, role], i) => {
    const x = M + i * colW;
    const cx = x + colW / 2;
    doc.setFont('times', 'normal').setFontSize(9.5).text(label, x + 8, y + 10);
    if (name) doc.setFont('times', 'bold').setFontSize(10).text(name.toUpperCase(), cx, y + 46, { align: 'center' });
    doc.setDrawColor(60).setLineWidth(0.6).line(x + 16, y + 50, x + colW - 16, y + 50);
    doc.setFont('times', 'italic').setFontSize(9).text(role, cx, y + 63, { align: 'center' });
  });

  // Footer on every page
  const pages = doc.getNumberOfPages();
  const printed = new Date().toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...MAROON).setLineWidth(0.5).line(M, H - 34, W - M, H - 34);
    doc.setTextColor(110).setFont('times', 'normal').setFontSize(8);
    doc.text(`${BRAND_TITLE} · Order List · Printed ${printed}`, M, H - 22);
    doc.text(`Page ${p} of ${pages}`, W - M, H - 22, { align: 'right' });
  }

  doc.save(`${slug(opts.title)}.pdf`);
}
