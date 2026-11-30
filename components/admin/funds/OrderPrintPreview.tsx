'use client';

import { useMemo, useState } from 'react';
import { PrintLetterhead, PrintPreview } from '@/components/admin/print/PrintPreview';
import { useAdminToast } from '@/components/admin/ToastContext';
import {
  exportOrdersPdf,
  itemLabel,
  ORDER_STATUS_TEXT,
  peso,
  type OrderSheetShow,
} from '@/components/admin/funds/orderExports';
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
 * Full-screen print preview for orders: a slim bar (drive, status, signature column, print, PDF)
 * over a live A4 sheet. Print uses the browser dialog (only the sheet prints); Download PDF uses
 * the jsPDF export. Mount it only while open so it starts from the page's current drive and tab.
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
  const { toast } = useAdminToast();
  const [drive, setDrive] = useState<number | null>(driveId);
  const [status, setStatus] = useState<StatusFilter>(() => STATUSES.find((s) => s.value === tab)?.value ?? 'all');
  const [signature, setSignature] = useState(tab === 'ready');
  const [building, setBuilding] = useState(false);

  const rows = useMemo(
    () =>
      orders
        .filter((o) => (!drive || o.campaign_id === drive) && (status === 'all' || o.status === status))
        .sort((a, b) => a.brother_name.localeCompare(b.brother_name)),
    [orders, drive, status],
  );
  const amount = rows.reduce((n, o) => n + (o.status === 'cancelled' ? 0 : o.total_amount), 0);

  const show: OrderSheetShow = { contact: true, signature };
  const driveName = drive ? drives.find(([id]) => id === drive)?.[1] ?? 'Drive' : 'All drives';
  const statusText = status === 'all' ? 'All orders' : STATUSES.find((s) => s.value === status)?.label ?? '';
  const title = `${driveName} — ${statusText}`;
  const details: [string, string][] = [
    ['Drive', driveName],
    ['Status', statusText],
    ['Orders', String(rows.length)],
    ['Date prepared', longDate(new Date())],
  ];

  const downloadPdf = async () => {
    setBuilding(true);
    try {
      await exportOrdersPdf({ title, details, orders: rows, show });
    } catch (e) {
      console.error(e);
      toast('error', 'Could not build the PDF.');
    } finally {
      setBuilding(false);
    }
  };

  return (
    <PrintPreview
      kicker="Orders · Print preview"
      title={title}
      onClose={onClose}
      canPrint={rows.length > 0}
      onPdf={() => void downloadPdf()}
      pdfBusy={building}
      footer={`${rows.length} ${rows.length === 1 ? 'order' : 'orders'} · ${peso(amount)}`}
      controls={
        <>
          <select className="pp-select" aria-label="Drive" value={drive ?? ''} onChange={(e) => setDrive(Number(e.target.value) || null)}>
            <option value="">All drives</option>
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
    >
      <PrintLetterhead />

      <h1 className="mt-8 text-center font-serif text-[20px] font-bold tracking-wide">ORDER LIST</h1>
      <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 font-serif text-[14px]">
        <span>
          {details
            .filter(([label]) => label !== 'Date prepared')
            .map(([label, v]) => (label === 'Orders' ? `${v} orders` : v))
            .join(' · ')}
        </span>
        <span>Date: {details.find(([label]) => label === 'Date prepared')?.[1]}</span>
      </div>

      {!rows.length ? <p className="mt-10 text-center text-sm text-[#777]">No orders match these filters.</p> : null}

      {rows.length ? (
        <section className="mt-7">
          <h2 className="font-serif text-[14px] font-bold uppercase text-[#730e1b]">Orders</h2>
          <table className="mt-2 w-full text-[11.5px]">
            <thead>
              <tr className="border-b border-[#bbb] text-left text-[11px] text-[#666]">
                <th className="w-7 py-1.5 pr-2 text-right font-medium">#</th>
                <th className="py-1.5 pr-2 font-medium">Ref</th>
                <th className="py-1.5 pr-2 font-medium">Buyer</th>
                <th className="py-1.5 pr-2 font-medium">Items</th>
                <th className="py-1.5 pr-2 text-right font-medium">Total</th>
                <th className="py-1.5 pr-2 font-medium">Status</th>
                {signature ? <th className="w-28 py-1.5 font-medium">Received by</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((o, i) => (
                <tr key={o.id} className="border-b border-[#eee] align-top">
                  <td className="py-1.5 pr-2 text-right tabular-nums text-[#888]">{i + 1}</td>
                  <td className="whitespace-nowrap py-1.5 pr-2 font-mono text-[10.5px]">{o.reference_code ?? `#${o.id}`}</td>
                  <td className="py-1.5 pr-2">
                    <span className="font-medium">{o.brother_name}</span>
                    {o.buyer_chapter || o.phone ? (
                      <span className="block text-[#777]">{[o.buyer_chapter, o.phone].filter(Boolean).join(' · ')}</span>
                    ) : null}
                  </td>
                  <td className="py-1.5 pr-2">
                    {o.items.map((it) => (
                      <span key={it.id} className="block">
                        {it.quantity}× {itemLabel(it)}
                      </span>
                    ))}
                  </td>
                  <td className="whitespace-nowrap py-1.5 pr-2 text-right tabular-nums">{peso(o.total_amount)}</td>
                  <td className="whitespace-nowrap py-1.5 pr-2">{ORDER_STATUS_TEXT[o.status]}</td>
                  {signature ? <td className="h-9 border-b border-[#999] py-1.5" /> : null}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-right text-[12px]">
            Total <span className="ml-2 font-semibold tabular-nums">{peso(amount)}</span>
          </p>
        </section>
      ) : null}
    </PrintPreview>
  );
}
