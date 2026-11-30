'use client';

import { useMemo, useState } from 'react';
import { PrintPreview } from '@/components/admin/print/PrintPreview';
import { buildOrdersPdf, peso } from '@/components/admin/funds/orderExports';
import type { CampaignOrderItem, OrderStatus } from '@/components/admin/types';

const STATUSES: { value: OrderStatus; label: string }[] = [
  { value: 'pending', label: 'To collect' },
  { value: 'paid', label: 'In production' },
  { value: 'ready', label: 'Ready to claim' },
  { value: 'claimed', label: 'Claimed' },
  { value: 'cancelled', label: 'Cancelled' },
];

type StatusFilter = OrderStatus | 'all';

const longDate = (d: Date) => d.toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' });

/**
 * Print preview for orders: drive, status and signature-column filters over the real order-list PDF.
 * Mount it only while open so it starts from the page's current drive and tab.
 */
export function OrderPrintPreview({
  onClose,
  orders,
  drives,
  driveId,
  tab,
}: {
  onClose: () => void;
  orders: CampaignOrderItem[];
  drives: [number, string][];
  driveId: number | null;
  tab: string;
}) {
  const [drive, setDrive] = useState<number | null>(driveId);
  const [status, setStatus] = useState<StatusFilter>(() => STATUSES.find((s) => s.value === tab)?.value ?? 'all');
  const [signature, setSignature] = useState(tab === 'ready');

  const rows = useMemo(
    () =>
      orders
        .filter((o) => (!drive || o.campaign_id === drive) && (status === 'all' || o.status === status))
        .sort((a, b) => a.brother_name.localeCompare(b.brother_name)),
    [orders, drive, status],
  );
  const amount = rows.reduce((n, o) => n + (o.status === 'cancelled' ? 0 : o.total_amount), 0);

  const driveName = drive ? drives.find(([id]) => id === drive)?.[1] ?? 'Fundraiser' : 'All fundraisers';
  const statusText = status === 'all' ? 'All orders' : STATUSES.find((s) => s.value === status)?.label ?? '';
  const title = `${driveName} — ${statusText}`;

  const build = () =>
    buildOrdersPdf({
      title,
      details: [
        ['Fundraiser', driveName],
        ['Status', statusText],
        ['Orders', String(rows.length)],
        ['Date prepared', longDate(new Date())],
      ],
      orders: rows,
      show: { contact: true, signature },
    });

  return (
    <PrintPreview
      title={title}
      subtitle={`Order list · A4 · ${rows.length} ${rows.length === 1 ? 'order' : 'orders'} · ${peso(amount)}`}
      build={build}
      buildKey={`${drive}|${status}|${signature}|${rows.map((r) => `${r.id}:${r.status}:${r.total_amount}`).join(',')}`}
      onClose={onClose}
      controls={
        <>
          <select className="pp-select" aria-label="Fundraiser" value={drive ?? ''} onChange={(e) => setDrive(Number(e.target.value) || null)}>
            <option value="">All fundraisers</option>
            {drives.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <select className="pp-select" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
            <option value="all">All orders</option>
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <label className="pp-note flex items-center gap-2">
            <input type="checkbox" className="accent-[#d4af37]" checked={signature} onChange={(e) => setSignature(e.target.checked)} />
            Signature column
          </label>
        </>
      }
    />
  );
}
