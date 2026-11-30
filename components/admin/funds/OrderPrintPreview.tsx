'use client';

import { Download, Printer, RotateCcw, X } from 'lucide-react';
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
import { LODGE_ADDRESS } from '@/lib/lodgeLocation';

const STATUSES: { value: OrderStatus; label: string }[] = [
  { value: 'pending', label: 'To collect' },
  { value: 'paid', label: 'In production' },
  { value: 'ready', label: 'Ready to claim' },
  { value: 'claimed', label: 'Claimed' },
  { value: 'cancelled', label: 'Cancelled' },
];

type Sort = 'name' | 'ref' | 'newest' | 'oldest';
const SORTS: { value: Sort; label: string }[] = [
  { value: 'name', label: 'Buyer A–Z' },
  { value: 'ref', label: 'Ref code' },
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
];

type Show = OrderSheetShow;
const SHOW_LABEL: Record<keyof Show, string> = {
  totals: 'Item totals',
  list: 'Order list',
  contact: 'Phone & chapter',
  notes: 'Buyer notes',
  signature: '"Received by" column',
};

type Filters = {
  drive: number | null;
  statuses: OrderStatus[];
  product: string;
  from: string;
  to: string;
  sort: Sort;
  show: Show;
};

/** Order date as YYYY-MM-DD in Philippine time, for the date range filter. */
const orderDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
const longDate = (ymd: string) =>
  new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function initialFilters(driveId: number | null, tab: string): Filters {
  const fromTab = STATUSES.find((s) => s.value === tab)?.value;
  return {
    drive: driveId,
    statuses: fromTab ? [fromTab] : STATUSES.filter((s) => s.value !== 'cancelled').map((s) => s.value),
    product: '',
    from: '',
    to: '',
    sort: 'name',
    show: { totals: true, list: true, contact: true, notes: false, signature: tab === 'ready' },
  };
}

/**
 * Full-screen print preview for orders: filters on the left, a live A4 sheet on the right.
 * Print uses the browser dialog (only the sheet prints); Download PDF reuses the jsPDF export.
 * Mount it only while open so the filters start from the page's current drive and tab.
 */
export function OrderPrintPreview({
  onClose,
  orders,
  drives,
  driveId,
  tab,
  logoUrl,
  signers,
}: {
  onClose: () => void;
  orders: CampaignOrderItem[];
  drives: [number, string][];
  driveId: number | null;
  tab: string;
  logoUrl?: string | null;
  /** Officer names for the signature block (blank lines when unknown). */
  signers: { masterCouncilor: string; treasurer: string };
}) {
  const { toast } = useAdminToast();
  const [filters, setFilters] = useState<Filters>(() => initialFilters(driveId, tab));
  const [building, setBuilding] = useState(false);
  const patch = (p: Partial<Filters>) => setFilters((f) => ({ ...f, ...p }));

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

  const inDrive = useMemo(
    () => (filters.drive ? orders.filter((o) => o.campaign_id === filters.drive) : orders),
    [orders, filters.drive],
  );
  const products = useMemo(
    () => [...new Set(inDrive.flatMap((o) => o.items.map((i) => i.product_name)))].sort((a, b) => a.localeCompare(b)),
    [inDrive],
  );

  const rows = useMemo(() => {
    const list = inDrive.filter((o) => {
      if (!filters.statuses.includes(o.status)) return false;
      if (filters.product && !o.items.some((i) => i.product_name === filters.product)) return false;
      const day = orderDay(o.created_at);
      if (filters.from && day < filters.from) return false;
      if (filters.to && day > filters.to) return false;
      return true;
    });
    const by: Record<Sort, (a: CampaignOrderItem, b: CampaignOrderItem) => number> = {
      name: (a, b) => a.brother_name.localeCompare(b.brother_name),
      ref: (a, b) => (a.reference_code ?? '').localeCompare(b.reference_code ?? ''),
      newest: (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      oldest: (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    };
    return [...list].sort(by[filters.sort]);
  }, [inDrive, filters]);

  const totals = useMemo(() => {
    const all = pickupSummary(rows);
    return filters.product ? all.filter((r) => r.product === filters.product) : all;
  }, [rows, filters.product]);
  const amount = rows.reduce((n, o) => n + (o.status === 'cancelled' ? 0 : o.total_amount), 0);

  const driveName = filters.drive ? drives.find(([id]) => id === filters.drive)?.[1] ?? 'Drive' : 'All drives';
  const statusText =
    filters.statuses.length === STATUSES.length
      ? 'All orders'
      : filters.statuses.map((s) => STATUSES.find((x) => x.value === s)?.label).join(', ') || 'No status';
  const title = `${driveName} — ${statusText}`;
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  /** Particulars printed under the title, same on screen and in the PDF. */
  const details: [string, string][] = [
    ['Drive', driveName],
    ['Status', statusText],
    ['Item', filters.product || 'All items'],
    [
      'Period',
      filters.from || filters.to
        ? `${filters.from ? longDate(filters.from) : 'Start'} to ${filters.to ? longDate(filters.to) : longDate(today)}`
        : 'All dates',
    ],
    ['Orders', String(rows.length)],
    ['Date prepared', longDate(today)],
  ];
  const sections = [filters.show.totals && totals.length ? 'totals' : null, filters.show.list ? 'list' : null].filter(Boolean);
  const numeral = (key: string) => ['I', 'II'][sections.indexOf(key)];

  const toggleStatus = (s: OrderStatus) =>
    patch({ statuses: filters.statuses.includes(s) ? filters.statuses.filter((x) => x !== s) : [...filters.statuses, s] });

  const downloadPdf = async () => {
    setBuilding(true);
    try {
      await exportOrdersPdf({ title, details, orders: rows, totals, show: filters.show, signers, logoUrl });
    } catch (e) {
      console.error(e);
      toast('error', 'Could not build the PDF.');
    } finally {
      setBuilding(false);
    }
  };

  const fieldClass = 'cs-input !h-9 !rounded-xl';

  return createPortal(
    <div className="order-print-root fixed inset-0 z-[80] flex flex-col bg-[#0b0809]/95 backdrop-blur-sm lg:flex-row">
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

      {/* Filters */}
      <aside className="print-hide flex max-h-[45dvh] shrink-0 flex-col border-b border-white/10 bg-[#141012] lg:max-h-none lg:w-[320px] lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div>
            <p className="cs-label !text-gold">Print preview</p>
            <p className="mt-1 text-sm text-white/70">
              {rows.length} {rows.length === 1 ? 'order' : 'orders'} · {peso(amount)}
            </p>
          </div>
          <button type="button" className="cs-icon-btn" onClick={onClose} aria-label="Close print preview">
            <X />
          </button>
        </div>

        <div className="grid flex-1 content-start gap-5 overflow-y-auto px-5 py-4 text-sm">
          <label className="grid gap-2">
            <span className="cs-label">Drive</span>
            <span className={fieldClass}>
              <select value={filters.drive ?? ''} onChange={(e) => patch({ drive: Number(e.target.value) || null, product: '' })}>
                <option value="">All drives</option>
                {drives.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </span>
          </label>

          <fieldset className="grid gap-2">
            <legend className="cs-label mb-2">Status</legend>
            {STATUSES.map((s) => (
              <label key={s.value} className="flex items-center gap-2 text-white/80">
                <input
                  type="checkbox"
                  className="accent-[#d4af37]"
                  checked={filters.statuses.includes(s.value)}
                  onChange={() => toggleStatus(s.value)}
                />
                {s.label}
                <span className="ml-auto text-xs tabular-nums text-white/40">
                  {inDrive.filter((o) => o.status === s.value).length}
                </span>
              </label>
            ))}
          </fieldset>

          <label className="grid gap-2">
            <span className="cs-label">Item</span>
            <span className={fieldClass}>
              <select value={filters.product} onChange={(e) => patch({ product: e.target.value })}>
                <option value="">All items</option>
                {products.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </span>
          </label>

          <div className="grid gap-2">
            <span className="cs-label">Ordered between</span>
            <div className="grid grid-cols-2 gap-2">
              <span className={fieldClass}>
                <input type="date" aria-label="From date" value={filters.from} max={filters.to || undefined} onChange={(e) => patch({ from: e.target.value })} />
              </span>
              <span className={fieldClass}>
                <input type="date" aria-label="To date" value={filters.to} min={filters.from || undefined} onChange={(e) => patch({ to: e.target.value })} />
              </span>
            </div>
          </div>

          <label className="grid gap-2">
            <span className="cs-label">Sort</span>
            <span className={fieldClass}>
              <select value={filters.sort} onChange={(e) => patch({ sort: e.target.value as Sort })}>
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </span>
          </label>

          <fieldset className="grid gap-2">
            <legend className="cs-label mb-2">Show on paper</legend>
            {(Object.keys(SHOW_LABEL) as (keyof Show)[]).map((key) => (
              <label key={key} className="flex items-center gap-2 text-white/80">
                <input
                  type="checkbox"
                  className="accent-[#d4af37]"
                  checked={filters.show[key]}
                  onChange={() => patch({ show: { ...filters.show, [key]: !filters.show[key] } })}
                />
                {SHOW_LABEL[key]}
              </label>
            ))}
          </fieldset>

          <button
            type="button"
            className="inline-flex items-center gap-1.5 justify-self-start text-xs text-white/55 hover:text-gold"
            onClick={() => setFilters(initialFilters(driveId, tab))}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset filters
          </button>
        </div>

        <div className="flex gap-2 border-t border-white/10 px-5 py-4">
          <button type="button" className="cs-btn cs-btn-ok flex-1" onClick={() => window.print()} disabled={!rows.length}>
            <Printer /> Print
          </button>
          <button type="button" className="cs-btn cs-btn-ghost flex-1" onClick={() => void downloadPdf()} disabled={!rows.length || building}>
            <Download /> {building ? 'Building…' : 'Download PDF'}
          </button>
        </div>
      </aside>

      {/* Paper */}
      <div className="print-stage flex-1 overflow-auto bg-[#2a2427] p-4 sm:p-8">
        <article className="print-paper mx-auto w-full max-w-[820px] bg-white px-6 py-8 font-serif text-[#111] shadow-[0_20px_60px_rgba(0,0,0,0.55)] sm:px-12 sm:py-12">
          {/* Letterhead */}
          <header className="flex items-center justify-between gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo may be a remote storage URL */}
            <img src={logoUrl || '/logo.png'} alt="" className="h-[4.5rem] w-[4.5rem] object-contain" />
            <div className="text-center">
              <p className="text-[1.35rem] font-bold text-[#730e1b]">{BRAND_TITLE}</p>
              <p className="mt-1 text-[12px] italic text-[#333]">{BRAND_SPONSOR}</p>
              <p className="mt-0.5 text-[11px] text-[#666]">{LODGE_ADDRESS}</p>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/isabela-masonic-lodge-60-logo.jpg" alt="" className="h-[4.5rem] w-[4.5rem] rounded-full object-cover" />
          </header>
          <div className="mt-4 border-t-[3px] border-[#730e1b]" />
          <div className="mt-[2px] border-t border-[#730e1b]" />

          <h1 className="mt-7 text-center text-lg font-bold tracking-[0.2em]">ORDER LIST</h1>
          <p className="mt-1 text-center text-[14px]">{title}</p>

          {/* Particulars */}
          <dl className="mt-6 grid grid-cols-1 gap-x-8 gap-y-1 text-[13px] sm:grid-cols-2">
            {details.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[7.5rem_1fr]">
                <dt className="font-bold">{label}:</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>

          {!rows.length ? <p className="mt-10 text-center text-sm italic text-[#777]">No orders match these filters.</p> : null}

          {rows.length && sections.includes('totals') ? (
            <section className="mt-7">
              <h2 className="text-[14px] font-bold text-[#730e1b]">{numeral('totals')}. ITEM TOTALS</h2>
              <table className="mt-2 w-full border-collapse text-[12px]">
                <thead>
                  <tr className="bg-[#730e1b] text-left text-white">
                    <th className="border border-[#c8c8c8] px-2 py-1.5">Item</th>
                    <th className="border border-[#c8c8c8] px-2 py-1.5">Choice</th>
                    <th className="w-16 border border-[#c8c8c8] px-2 py-1.5 text-right">Qty</th>
                    <th className="w-28 border border-[#c8c8c8] px-2 py-1.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {totals.map((r) => (
                    <tr key={`${r.product}-${r.option ?? ''}`}>
                      <td className="border border-[#c8c8c8] px-2 py-1.5">{r.product}</td>
                      <td className="border border-[#c8c8c8] px-2 py-1.5">{r.option ?? '—'}</td>
                      <td className="border border-[#c8c8c8] px-2 py-1.5 text-right tabular-nums">{r.quantity}</td>
                      <td className="border border-[#c8c8c8] px-2 py-1.5 text-right tabular-nums">{peso(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-[#f2eee8] font-bold">
                    <td className="border border-[#c8c8c8] px-2 py-1.5" colSpan={2}>
                      Total
                    </td>
                    <td className="border border-[#c8c8c8] px-2 py-1.5 text-right tabular-nums">{totals.reduce((n, r) => n + r.quantity, 0)}</td>
                    <td className="border border-[#c8c8c8] px-2 py-1.5 text-right tabular-nums">{peso(totals.reduce((n, r) => n + r.amount, 0))}</td>
                  </tr>
                </tfoot>
              </table>
            </section>
          ) : null}

          {rows.length && sections.includes('list') ? (
            <section className="mt-7">
              <h2 className="text-[14px] font-bold text-[#730e1b]">{numeral('list')}. ORDERS</h2>
              <table className="mt-2 w-full border-collapse text-[11.5px]">
                <thead>
                  <tr className="bg-[#730e1b] text-left text-white">
                    <th className="w-9 border border-[#c8c8c8] px-2 py-1.5 text-right">No.</th>
                    <th className="border border-[#c8c8c8] px-2 py-1.5">Ref</th>
                    <th className="border border-[#c8c8c8] px-2 py-1.5">Buyer</th>
                    <th className="border border-[#c8c8c8] px-2 py-1.5">Items</th>
                    <th className="border border-[#c8c8c8] px-2 py-1.5 text-right">Total</th>
                    <th className="border border-[#c8c8c8] px-2 py-1.5">Status</th>
                    {filters.show.signature ? <th className="w-28 border border-[#c8c8c8] px-2 py-1.5">Received by</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((o, i) => (
                    <tr key={o.id} className="align-top odd:bg-white even:bg-[#faf8f5]">
                      <td className="border border-[#c8c8c8] px-2 py-1.5 text-right tabular-nums">{i + 1}</td>
                      <td className="whitespace-nowrap border border-[#c8c8c8] px-2 py-1.5">{o.reference_code ?? `#${o.id}`}</td>
                      <td className="border border-[#c8c8c8] px-2 py-1.5">
                        <span className="font-bold">{o.brother_name}</span>
                        {filters.show.contact && (o.buyer_chapter || o.phone) ? (
                          <span className="block text-[#555]">{[o.buyer_chapter, o.phone].filter(Boolean).join(' · ')}</span>
                        ) : null}
                        {filters.show.notes && o.notes ? <span className="block italic text-[#555]">“{o.notes}”</span> : null}
                      </td>
                      <td className="border border-[#c8c8c8] px-2 py-1.5">
                        {o.items.map((it) => (
                          <span key={it.id} className="block">
                            {it.quantity}× {itemLabel(it)}
                          </span>
                        ))}
                      </td>
                      <td className="whitespace-nowrap border border-[#c8c8c8] px-2 py-1.5 text-right tabular-nums">{peso(o.total_amount)}</td>
                      <td className="whitespace-nowrap border border-[#c8c8c8] px-2 py-1.5">{ORDER_STATUS_TEXT[o.status]}</td>
                      {filters.show.signature ? <td className="h-9 border border-[#c8c8c8] px-2 py-1.5" /> : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}

          {rows.length ? (
            <p className="mt-4 text-[12.5px] italic">
              Total of {rows.length} order(s); amount (excluding cancelled): {peso(amount)}.
            </p>
          ) : null}

          {/* Signatories */}
          <section className="mt-14 grid grid-cols-3 gap-6 text-[12.5px]" style={{ breakInside: 'avoid' }}>
            {(
              [
                ['Prepared by:', signers.treasurer, 'Treasurer'],
                ['Noted by:', signers.masterCouncilor, 'Master Councilor'],
                ['Approved by:', '', 'Chapter Advisor'],
              ] as const
            ).map(([label, name, role]) => (
              <div key={role}>
                <p>{label}</p>
                <p className="mt-8 min-h-[1.25rem] text-center font-bold uppercase">{name}</p>
                <div className="border-t border-[#333]" />
                <p className="mt-1 text-center italic">{role}</p>
              </div>
            ))}
          </section>
        </article>
      </div>
    </div>,
    document.body,
  );
}
