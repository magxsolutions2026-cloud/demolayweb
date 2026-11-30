'use client';

import { Download, Printer, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAdminToast } from '@/components/admin/ToastContext';
import {
  exportOrdersPdf,
  itemLabel,
  ORDER_STATUS_TEXT,
  peso,
  pickupSummary,
  type OrderSheetShow,
} from '@/components/admin/funds/orderExports';
import type { CampaignOrderItem, OrderStatus } from '@/components/admin/types';
import { BRAND_SPONSOR, BRAND_TITLE } from '@/lib/brand';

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
  logoUrl,
}: {
  onClose: () => void;
  orders: CampaignOrderItem[];
  drives: [number, string][];
  driveId: number | null;
  tab: string;
  logoUrl?: string | null;
}) {
  const { toast } = useAdminToast();
  const [drive, setDrive] = useState<number | null>(driveId);
  const [status, setStatus] = useState<StatusFilter>(() => STATUSES.find((s) => s.value === tab)?.value ?? 'all');
  const [signature, setSignature] = useState(tab === 'ready');
  const [building, setBuilding] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const rows = useMemo(
    () =>
      orders
        .filter((o) => (!drive || o.campaign_id === drive) && (status === 'all' || o.status === status))
        .sort((a, b) => a.brother_name.localeCompare(b.brother_name)),
    [orders, drive, status],
  );
  const totals = useMemo(() => pickupSummary(rows), [rows]);
  const amount = rows.reduce((n, o) => n + (o.status === 'cancelled' ? 0 : o.total_amount), 0);

  const show: OrderSheetShow = { totals: true, list: true, contact: true, notes: false, signature };
  const driveName = drive ? drives.find(([id]) => id === drive)?.[1] ?? 'Drive' : 'All drives';
  const statusText = status === 'all' ? 'All orders' : STATUSES.find((s) => s.value === status)?.label ?? '';
  const title = `${driveName} — ${statusText}`;
  const details: [string, string][] = [
    ['Drive', driveName],
    ['Status', statusText],
    ['Orders', String(rows.length)],
    ['Date prepared', longDate(new Date())],
  ];
  const sections = totals.length ? ['totals', 'list'] : ['list'];

  const downloadPdf = async () => {
    setBuilding(true);
    try {
      await exportOrdersPdf({ title, details, orders: rows, totals, show, logoUrl });
    } catch (e) {
      console.error(e);
      toast('error', 'Could not build the PDF.');
    } finally {
      setBuilding(false);
    }
  };

  const selectClass = 'cs-input !h-9 !rounded-xl !px-3';

  return createPortal(
    <div className="order-print-root fixed inset-0 z-[80] flex flex-col bg-[#0b0809]/95 backdrop-blur-sm">
      <style>{`
        @page { size: A4; margin: 12mm; }
        @media print {
          body > *:not(.order-print-root) { display: none !important; }
          .order-print-root { position: static !important; display: block !important; background: #fff !important; backdrop-filter: none !important; }
          .order-print-root .print-hide { display: none !important; }
          .order-print-root .print-stage { overflow: visible !important; padding: 0 !important; background: #fff !important; }
          .order-print-root .print-paper { box-shadow: none !important; max-width: none !important; padding: 0 !important; margin: 0 !important; }
          .order-print-root tr { break-inside: avoid; }
        }
      `}</style>

      {/* Controls */}
      <div className="print-hide flex flex-wrap items-center gap-2 border-b border-white/10 bg-[#141012] px-4 py-3 sm:gap-3 sm:px-6">
        <span className={selectClass}>
          <select aria-label="Drive" value={drive ?? ''} onChange={(e) => setDrive(Number(e.target.value) || null)}>
            <option value="">All drives</option>
            {drives.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </span>
        <span className={selectClass}>
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
            <option value="all">All orders</option>
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </span>
        <label className="flex items-center gap-2 text-sm text-white/75">
          <input type="checkbox" className="accent-[#d4af37]" checked={signature} onChange={(e) => setSignature(e.target.checked)} />
          Signature column
        </label>
        <span className="text-sm text-white/50">
          {rows.length} {rows.length === 1 ? 'order' : 'orders'} · {peso(amount)}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" className="cs-btn cs-btn-ok cs-btn-sm" onClick={() => window.print()} disabled={!rows.length}>
            <Printer /> Print
          </button>
          <button type="button" className="cs-btn cs-btn-ghost cs-btn-sm" onClick={() => void downloadPdf()} disabled={!rows.length || building}>
            <Download /> {building ? 'Building…' : 'PDF'}
          </button>
          <button type="button" className="cs-icon-btn" onClick={onClose} aria-label="Close print preview">
            <X />
          </button>
        </div>
      </div>

      {/* Paper */}
      <div className="print-stage flex-1 overflow-auto bg-[#2a2427] p-4 sm:p-8">
        <article className="print-paper mx-auto w-full max-w-[820px] bg-white px-6 py-8 text-[#111] shadow-[0_20px_60px_rgba(0,0,0,0.55)] sm:px-12 sm:py-12">
          <header className="flex items-center gap-3 border-b border-[#d9d9d9] pb-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo may be a remote storage URL */}
            <img src={logoUrl || '/logo.png'} alt="" className="h-11 w-11 object-contain" />
            <div className="min-w-0">
              <p className="font-serif text-[15px] font-bold text-[#730e1b]">{BRAND_TITLE}</p>
              <p className="text-[11px] text-[#666]">{BRAND_SPONSOR}</p>
            </div>
          </header>

          <h1 className="mt-6 text-[20px] font-semibold">Order list</h1>
          <p className="mt-1 text-[12px] text-[#666]">{details.map(([, v], i) => (i === 2 ? `${v} orders` : v)).join(' · ')}</p>

          {!rows.length ? <p className="mt-10 text-center text-sm text-[#777]">No orders match these filters.</p> : null}

          {rows.length && sections.includes('totals') ? (
            <section className="mt-7">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#666]">Item totals</h2>
              <table className="mt-2 w-full text-[12px]">
                <thead>
                  <tr className="border-b border-[#bbb] text-left text-[11px] text-[#666]">
                    <th className="py-1.5 pr-2 font-medium">Item</th>
                    <th className="py-1.5 pr-2 font-medium">Choice</th>
                    <th className="w-14 py-1.5 pr-2 text-right font-medium">Qty</th>
                    <th className="w-28 py-1.5 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {totals.map((r) => (
                    <tr key={`${r.product}-${r.option ?? ''}`} className="border-b border-[#eee]">
                      <td className="py-1.5 pr-2">{r.product}</td>
                      <td className="py-1.5 pr-2">{r.option ?? '—'}</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{r.quantity}</td>
                      <td className="py-1.5 text-right tabular-nums">{peso(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[#bbb] font-semibold">
                    <td className="py-1.5 pr-2" colSpan={2}>
                      Total
                    </td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">{totals.reduce((n, r) => n + r.quantity, 0)}</td>
                    <td className="py-1.5 text-right tabular-nums">{peso(totals.reduce((n, r) => n + r.amount, 0))}</td>
                  </tr>
                </tfoot>
              </table>
            </section>
          ) : null}

          {rows.length ? (
            <section className="mt-8">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#666]">Orders</h2>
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
        </article>
      </div>
    </div>,
    document.body,
  );
}
