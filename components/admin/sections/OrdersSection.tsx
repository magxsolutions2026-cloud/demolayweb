'use client';

import { ArrowLeftRight, Ban, Plus, CheckCheck, ClipboardList, Download, Hammer, HandCoins, Mail, PackageCheck, Printer, Receipt, Timer, Undo2, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAdminData } from '@/components/admin/AdminDataProvider';
import { AdminGhostButton, AdminPrimaryButton } from '@/components/admin/AdminButtons';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { DashboardModal } from '@/components/admin/DashboardModal';
import { useAdminToast } from '@/components/admin/ToastContext';
import { NewOrderModal } from '@/components/admin/funds/NewOrderModal';
import { OrderPrintPreview } from '@/components/admin/funds/OrderPrintPreview';
import { itemLabel, ORDER_STATUS_TEXT, peso, pickupSummary } from '@/components/admin/funds/orderExports';
import { exportOrdersXlsx } from '@/components/admin/excel/ordersXlsx';
import { ADMIN_BASE } from '@/components/admin/shell/nav';
import type { CampaignOrderItem, CampaignProductItem, OrderStatus } from '@/components/admin/types';
import { DataList, type DataColumn } from '@/components/admin/ui/DataList';
import { DetailsDrawer } from '@/components/admin/ui/DetailsDrawer';
import { KpiTile } from '@/components/admin/ui/KpiTile';
import { PageHeader } from '@/components/admin/ui/PageHeader';
import { StatusChip, toneFor } from '@/components/admin/ui/StatusChip';
import { useQueryState } from '@/components/admin/ui/useQueryState';
import { formatRelativeTime } from '@/lib/formatRelativeTime';
import { type DriveCard, OrdersDrivePicker } from './OrdersDrivePicker';

const TABS = ['pending', 'paid', 'ready', 'claimed', 'cancelled', 'all'] as const;
type Tab = (typeof TABS)[number];
/** Status names come from ORDER_STATUS_TEXT so tabs, chips, exports and print all match. */
export const STATUS_LABEL: Record<OrderStatus, string> = ORDER_STATUS_TEXT;
const TAB_LABEL: Record<Tab, string> = { ...ORDER_STATUS_TEXT, all: 'All' };

type EmailAsk = { ids: number[]; kind: 'paid' | 'ready' | 'update' };
const ASK_COPY: Record<EmailAsk['kind'], { title: string; action: string; hint: string; placeholder: string }> = {
  paid: {
    title: 'Mark as paid',
    action: 'Mark paid',
    hint: 'Buyers get a "Payment received — we will tell you when it is ready" email.',
    placeholder: 'Optional, e.g. Shirts will be ready around Dec 10.',
  },
  ready: {
    title: 'Mark as ready to claim',
    action: 'Mark ready',
    hint: 'Buyers get a "Your order is ready to claim" email. Add where and when to pick up.',
    placeholder: 'e.g. Pickup at the chapter hall, Saturday 2–5 PM.',
  },
  update: {
    title: 'Email an update',
    action: 'Send update',
    hint: 'Status stays the same. Use this for delays or announcements.',
    placeholder: 'e.g. Sorry, the shirts are delayed — they arrive next week.',
  },
};

const fmtDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';

/** The one next step for an order, shown as a button. */
function NextStep({ order, onSet, size = 'sm' }: { order: CampaignOrderItem; onSet: (s: OrderStatus) => void; size?: 'sm' | 'md' }) {
  const sm = size === 'sm' ? ' cs-btn-sm' : '';
  if (order.status === 'pending')
    return (
      <button type="button" className={`cs-btn cs-btn-ok${sm}`} onClick={() => onSet('paid')}>
        <Wallet /> Mark paid
      </button>
    );
  if (order.status === 'paid')
    return (
      <button type="button" className={`cs-btn cs-btn-primary${sm}`} onClick={() => onSet('ready')}>
        <PackageCheck /> Mark ready
      </button>
    );
  if (order.status === 'ready')
    return (
      <button type="button" className={`cs-btn cs-btn-ghost${sm}`} onClick={() => onSet('claimed')}>
        <CheckCheck /> Mark claimed
      </button>
    );
  return null;
}

/** A drive as returned by GET /api/admin/funds/campaigns (only the fields the picker uses). */
type DriveRow = {
  id: number;
  name: string;
  status: string;
  campaign_type: string;
  start_date: string | null;
  end_date: string | null;
  cover_image_url: string | null;
  created_at?: string;
  products?: CampaignProductItem[];
};

const manilaToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
const shortDate = (ymd: string) =>
  new Date(`${ymd.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function driveState(d: DriveRow | undefined, today: string): DriveCard['state'] {
  if (!d) return 'ended';
  if (d.status === 'draft') return 'draft';
  if (d.status !== 'active') return 'ended';
  const start = d.start_date?.slice(0, 10) ?? '';
  const end = d.end_date?.slice(0, 10) ?? '';
  if (start && today < start) return 'upcoming';
  if (end && today > end) return 'ended';
  return 'open';
}

const PREVIOUS: Partial<Record<OrderStatus, OrderStatus>> = { paid: 'pending', ready: 'paid', claimed: 'ready', cancelled: 'pending' };

export function OrdersSection() {
  const { orders, updateOrders, booting, refresh, fundsRefreshSignal } = useAdminData();
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const { toast } = useAdminToast();
  const { params, set } = useQueryState();
  const [selected, setSelected] = useState<number[]>([]);
  const [cancelIds, setCancelIds] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [noteDraft, setNoteDraft] = useState<{ id: number; text: string } | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [ask, setAsk] = useState<EmailAsk | null>(null);
  const [askMessage, setAskMessage] = useState('');
  const [askNotify, setAskNotify] = useState(true);

  const [driveRows, setDriveRows] = useState<DriveRow[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/funds/campaigns', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : { campaigns: [] }))
      .then((j) => !cancelled && setDriveRows(Array.isArray(j.campaigns) ? j.campaigns : []))
      .catch(() => !cancelled && setDriveRows([]));
    return () => {
      cancelled = true;
    };
  }, [fundsRefreshSignal]);

  /** Product-sale drives plus any drive that has orders, with what needs attention in each. */
  const driveCards = useMemo<DriveCard[]>(() => {
    const today = manilaToday();
    const meta = new Map((driveRows ?? []).map((d) => [Number(d.id), d]));
    const cards = new Map<number, DriveCard>();
    const card = (id: number, name: string) => {
      let c = cards.get(id);
      if (!c) {
        const d = meta.get(id);
        c = {
          id,
          name: d?.name ?? name,
          state: driveState(d, today),
          dates: d?.start_date && d?.end_date ? `${shortDate(d.start_date)} – ${shortDate(d.end_date)}` : null,
          cover: d?.cover_image_url ?? null,
          orders: 0,
          toCollect: 0,
          proofs: 0,
          ready: 0,
          collected: 0,
        };
        cards.set(id, c);
      }
      return c;
    };
    for (const d of driveRows ?? []) if (d.campaign_type === 'sale') card(Number(d.id), d.name);
    for (const o of orders) {
      const c = card(o.campaign_id, o.campaign_name);
      if (o.status !== 'cancelled') c.orders += 1;
      if (o.status === 'pending') {
        c.toCollect += 1;
        if (o.payment_submitted_at) c.proofs += 1;
      }
      if (o.status === 'ready') c.ready += 1;
      if (o.status === 'paid' || o.status === 'ready' || o.status === 'claimed') c.collected += o.total_amount;
    }
    const rank = { open: 0, upcoming: 1, draft: 2, ended: 3 } as const;
    return [...cards.values()].sort((a, b) => rank[a.state] - rank[b.state] || b.id - a.id);
  }, [driveRows, orders]);
  const drives = useMemo<[number, string][]>(() => driveCards.map((d) => [d.id, d.name]), [driveCards]);

  // drive=<id> or drive=all come from the URL. Without one, skip the picker when there is no real
  // choice: a link to one order opens its drive, and a single drive opens directly.
  const driveParam = params.get('drive');
  const allDrives = driveParam === 'all';
  const linkedOrderId = Number(params.get('order')) || null;
  const driveId =
    Number(driveParam) ||
    (allDrives
      ? null
      : (linkedOrderId ? orders.find((o) => o.id === linkedOrderId)?.campaign_id : undefined) ??
        (driveCards.length === 1 ? driveCards[0].id : null));
  const picking = !allDrives && !driveId;
  const driveName = allDrives ? 'All fundraisers' : drives.find(([id]) => id === driveId)?.[1] ?? 'Fundraiser';
  /** Keeps the current drive (or "all") on links within Orders. */
  const driveQuery = allDrives ? '&drive=all' : driveId ? `&drive=${driveId}` : '';

  const newOrderDrive = useMemo(() => {
    const row = driveId ? driveRows?.find((d) => d.id === driveId) : undefined;
    return row && row.campaign_type === 'sale' ? { id: row.id, name: row.name, products: row.products ?? [] } : null;
  }, [driveRows, driveId]);
  const scoped = useMemo(() => (driveId ? orders.filter((o) => o.campaign_id === driveId) : orders), [orders, driveId]);

  const stats = useMemo(() => {
    const s = { pending: 0, paid: 0, ready: 0, claimed: 0, cancelled: 0, all: scoped.length, toCollect: 0, collected: 0, proofs: 0 };
    for (const o of scoped) {
      s[o.status] += 1;
      if (o.status === 'pending') {
        s.toCollect += o.total_amount;
        if (o.payment_submitted_at) s.proofs += 1;
      }
      if (o.status === 'paid' || o.status === 'ready' || o.status === 'claimed') s.collected += o.total_amount;
    }
    return s;
  }, [scoped]);

  const rawTab = params.get('status') as Tab | null;
  const tab: Tab = rawTab && TABS.includes(rawTab) ? rawTab : stats.pending > 0 ? 'pending' : 'all';
  // In "Unpaid", orders whose buyer already sent proof of payment come first.
  const rows = useMemo(() => {
    const list = tab === 'all' ? scoped : scoped.filter((o) => o.status === tab);
    return tab === 'pending' ? [...list].sort((a, b) => Number(!!b.payment_submitted_at) - Number(!!a.payment_submitted_at)) : list;
  }, [scoped, tab]);
  const pickup = useMemo(() => pickupSummary(tab === 'cancelled' ? [] : rows), [rows, tab]);

  const openId = Number(params.get('order')) || null;
  const open = openId ? orders.find((o) => o.id === openId) ?? null : null;
  const visibleSelection = selected.filter((id) => rows.some((r) => r.id === id));

  const setStatus = async (ids: number[], status: OrderStatus, mail?: { notify: boolean; message: string }) => {
    if (ids.length === 0) return;
    setBusy(true);
    try {
      const res = await updateOrders(ids, { status, notify: mail?.notify, message: mail?.message || undefined });
      setSelected([]);
      const noun = ids.length === 1 ? 'Order' : `${ids.length} orders`;
      const mailed = mail?.notify ? ` · ${res.emailed} emailed${res.failed ? `, ${res.failed} failed` : ''}` : '';
      toast(res.failed ? 'error' : 'success', `${noun} marked ${STATUS_LABEL[status].toLowerCase()}${mailed}.`);
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not update the order.');
    } finally {
      setBusy(false);
    }
  };

  /** Paid and Ready ask whether to email buyers; other statuses apply right away. */
  const requestStatus = (ids: number[], status: OrderStatus) => {
    if (status === 'paid' || status === 'ready') {
      setAskMessage('');
      setAskNotify(true);
      setAsk({ ids, kind: status });
    } else {
      void setStatus(ids, status);
    }
  };

  const confirmAsk = async () => {
    if (!ask) return;
    if (ask.kind === 'update') {
      if (!askMessage.trim()) {
        toast('error', 'Write the update to send.');
        return;
      }
      setBusy(true);
      try {
        const res = await updateOrders(ask.ids, { action: 'email', message: askMessage });
        toast(res.failed ? 'error' : 'success', `Update emailed to ${res.emailed} buyer${res.emailed === 1 ? '' : 's'}${res.failed ? `, ${res.failed} failed` : ''}.`);
        setSelected([]);
        setAsk(null);
      } catch (e) {
        toast('error', e instanceof Error ? e.message : 'Could not send the update.');
      } finally {
        setBusy(false);
      }
      return;
    }
    await setStatus(ask.ids, ask.kind, { notify: askNotify, message: askMessage });
    setAsk(null);
  };

  const saveNote = async () => {
    if (!open || !noteDraft) return;
    try {
      await updateOrders([open.id], { admin_note: noteDraft.text });
      setNoteDraft(null);
      toast('success', 'Note saved.');
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not save the note.');
    }
  };

  const exportTitle = `${driveName} — ${TAB_LABEL[tab]} orders`;


  const columns: DataColumn<CampaignOrderItem>[] = [
    {
      key: 'ref',
      header: 'Ref',
      sortValue: (o) => o.reference_code ?? '',
      render: (o) => <span className="font-mono text-xs tracking-wider text-gold">{o.reference_code ?? `#${o.id}`}</span>,
    },
    {
      key: 'buyer',
      header: 'Buyer',
      sortValue: (o) => o.brother_name.toLowerCase(),
      render: (o) => (
        <span className="block min-w-0 max-w-[220px]">
          <span className="block truncate font-medium">{o.brother_name}</span>
          <span className="block truncate text-xs text-white/45">{o.buyer_chapter || o.phone || o.email}</span>
        </span>
      ),
    },
    {
      key: 'items',
      header: 'Items',
      render: (o) => (
        <span className="block max-w-[280px] truncate text-white/75" title={o.items.map((i) => `${i.quantity}× ${itemLabel(i)}`).join(', ')}>
          {o.items.map((i) => `${i.quantity}× ${itemLabel(i)}`).join(', ') || '—'}
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      sortValue: (o) => o.total_amount,
      className: 'text-right',
      render: (o) => <span className="tabular-nums">{peso(o.total_amount)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (o) => (
        <span className="flex flex-wrap items-center gap-1.5">
          <StatusChip tone={toneFor(o.status)}>{STATUS_LABEL[o.status]}</StatusChip>
          {o.status === 'pending' && o.payment_submitted_at ? <StatusChip tone="green">Proof sent</StatusChip> : null}
        </span>
      ),
    },
    {
      key: 'when',
      header: 'Ordered',
      sortValue: (o) => new Date(o.created_at).getTime(),
      render: (o) => (
        <span className="text-xs text-white/55" title={fmtDate(o.created_at)}>
          {formatRelativeTime(o.created_at)}
        </span>
      ),
    },
  ];

  if (picking) {
    return (
      <>
        <PageHeader kicker="Fundraising" title="Orders" lead="Choose a fundraiser to see its orders." />
        <OrdersDrivePicker
          drives={driveCards}
          loading={booting || driveRows === null}
          totalOrders={orders.length}
          onPick={(d) => set({ drive: String(d), status: null, order: null })}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        kicker="Fundraising · Orders"
        title={driveName}
        lead="Mark paid when the money arrives, ready when the item is done, and claimed when the buyer has it. Buyers are emailed at each step."
        actions={
          <>
            {newOrderDrive ? (
              <button type="button" className="cs-btn cs-btn-primary" onClick={() => setNewOrderOpen(true)}>
                <Plus /> New order
              </button>
            ) : null}
            {driveCards.length > 1 ? (
              <button type="button" className="cs-btn cs-btn-ghost" onClick={() => set({ drive: null, status: null, order: null })}>
                <ArrowLeftRight /> Change fundraiser
              </button>
            ) : null}
            <button type="button" className="cs-btn cs-btn-ghost" onClick={() => void exportOrdersXlsx(rows, exportTitle).catch(() => toast('error', 'Could not build the Excel file.'))} disabled={!rows.length}>
              <Download /> Excel
            </button>
            <button type="button" className="cs-btn cs-btn-ghost" onClick={() => setPrintOpen(true)} disabled={!orders.length}>
              <Printer /> Print preview
            </button>
          </>
        }
      />

      <div className="mb-[14px] grid grid-cols-2 gap-[14px] xl:grid-cols-4">
        <KpiTile
          label="Unpaid"
          value={stats.pending}
          note={stats.proofs ? `${stats.proofs} sent proof · ${peso(stats.toCollect)} to collect` : `${peso(stats.toCollect)} to collect`}
          icon={Timer}
          color="var(--cs-amber)"
          href={`${ADMIN_BASE}/orders?status=pending${driveQuery}`}
        />
        <KpiTile
          label="In production"
          value={stats.paid}
          note="Paid, item not ready yet"
          icon={Hammer}
          href={`${ADMIN_BASE}/orders?status=paid${driveQuery}`}
        />
        <KpiTile
          label="Ready to claim"
          value={stats.ready}
          note="Waiting for pickup"
          icon={PackageCheck}
          color="var(--cs-green)"
          href={`${ADMIN_BASE}/orders?status=ready${driveQuery}`}
        />
        <KpiTile
          label="Collected"
          value={peso(stats.collected)}
          note={`${stats.claimed} claimed`}
          icon={Wallet}
          color="var(--cs-green)"
          href={`${ADMIN_BASE}/orders?status=all${driveQuery}`}
        />
      </div>

      {pickup.length > 0 ? (
        <details className="cs-tile mb-[14px] p-4" open={tab === 'paid' || tab === 'ready'}>
          <summary className="flex cursor-pointer list-none items-center gap-2">
            <ClipboardList className="h-4 w-4 text-gold" />
            <span className="cs-tile-title">Item totals</span>
            <span className="cs-tile-sub !mt-0 ml-1">for the {TAB_LABEL[tab].toLowerCase()} list — use it to pack</span>
          </summary>
          <div className="mt-3 flex flex-wrap gap-2">
            {pickup.map((r) => (
              <span key={`${r.product}-${r.option}`} className="rounded-xl bg-black/25 px-3 py-2 text-sm shadow-[inset_0_0_0_1px_var(--cs-line)]">
                <span className="text-white/80">{r.product}</span>
                {r.option ? <span className="text-white/45"> · {r.option}</span> : null}
                <span className="ml-2 font-semibold tabular-nums text-gold">×{r.quantity}</span>
              </span>
            ))}
          </div>
        </details>
      ) : null}

      {visibleSelection.length > 0 ? (
        <div className="cs-tile mb-3 flex flex-wrap items-center gap-3 px-4 py-3 shadow-[inset_0_0_0_1px_var(--cs-edge)]">
          <span className="cs-label !text-gold">{visibleSelection.length} selected</span>
          <div className="ml-auto flex flex-wrap gap-2">
            {tab === 'pending' || tab === 'all' ? (
              <button type="button" className="cs-btn cs-btn-ok cs-btn-sm" disabled={busy} onClick={() => requestStatus(visibleSelection, 'paid')}>
                <Wallet /> Mark paid
              </button>
            ) : null}
            {tab === 'paid' || tab === 'all' ? (
              <button type="button" className="cs-btn cs-btn-primary cs-btn-sm" disabled={busy} onClick={() => requestStatus(visibleSelection, 'ready')}>
                <PackageCheck /> Mark ready
              </button>
            ) : null}
            {tab === 'ready' || tab === 'all' ? (
              <button type="button" className="cs-btn cs-btn-ghost cs-btn-sm" disabled={busy} onClick={() => requestStatus(visibleSelection, 'claimed')}>
                <CheckCheck /> Mark claimed
              </button>
            ) : null}
            <button
              type="button"
              className="cs-btn cs-btn-ghost cs-btn-sm"
              disabled={busy}
              onClick={() => {
                setAskMessage('');
                setAsk({ ids: visibleSelection, kind: 'update' });
              }}
            >
              <Mail /> Email update
            </button>
            <button type="button" className="cs-btn cs-btn-ghost cs-btn-sm" onClick={() => setSelected([])}>
              Clear
            </button>
          </div>
        </div>
      ) : null}

      <DataList
        rows={rows}
        columns={columns}
        getRowId={(o) => o.id}
        searchText={(o) => `${o.reference_code} ${o.brother_name} ${o.buyer_chapter ?? ''} ${o.email} ${o.phone} ${o.items.map((i) => itemLabel(i)).join(' ')}`}
        searchPlaceholder="Search name, chapter, ref code…"
        tabs={TABS.map((t) => ({ value: t, label: TAB_LABEL[t], count: stats[t] }))}
        activeTab={tab}
        onTabChange={(value) => {
          setSelected([]);
          set({ status: value, order: null });
        }}
        onRowClick={(o) => set({ order: String(o.id) })}
        activeRowId={openId}
        selection={tab === 'claimed' || tab === 'cancelled' ? undefined : { ids: visibleSelection, onChange: setSelected }}
        rowActions={(o) => <NextStep order={o} onSet={(s) => requestStatus([o.id], s)} />}
        emptyTitle={tab === 'pending' ? 'No unpaid orders' : 'No orders here'}
        emptyDescription="Orders from the public fundraiser page show up here right away."
        pageSize={15}
      />

      <DetailsDrawer
        open={!!open}
        onClose={() => {
          setNoteDraft(null);
          set({ order: null });
        }}
        title={open?.brother_name ?? ''}
        subtitle={open ? `${open.reference_code ?? `#${open.id}`} · ${open.campaign_name}` : ''}
        avatar={
          open ? (
            <span className="cs-avatar-sm !h-12 !w-12">
              <HandCoins className="h-5 w-5" />
            </span>
          ) : null
        }
        chip={open ? <StatusChip tone={toneFor(open.status)}>{STATUS_LABEL[open.status]}</StatusChip> : null}
        footer={
          open ? (
            <>
              <NextStep order={open} size="md" onSet={(s) => requestStatus([open.id], s)} />
              {PREVIOUS[open.status] ? (
                <button type="button" className="cs-btn cs-btn-ghost" disabled={busy} onClick={() => void setStatus([open.id], PREVIOUS[open.status]!)}>
                  <Undo2 /> {open.status === 'cancelled' ? 'Restore' : 'Undo'}
                </button>
              ) : null}
              {open.status !== 'cancelled' && open.status !== 'claimed' ? (
                <button type="button" className="cs-btn cs-btn-danger" onClick={() => setCancelIds([open.id])}>
                  <Ban /> Cancel order
                </button>
              ) : null}
            </>
          ) : null
        }
      >
        {open ? (
          <div className="grid gap-5">
            <ol className="grid grid-cols-4 gap-2 text-center">
              {(
                [
                  ['Ordered', open.created_at],
                  ['Paid', open.paid_at],
                  ['Ready', open.ready_at],
                  ['Claimed', open.claimed_at],
                ] as const
              ).map(([label, at]) => (
                <li
                  key={label}
                  className={`rounded-xl px-2 py-2.5 shadow-[inset_0_0_0_1px_var(--cs-line)] ${at ? 'bg-[color-mix(in_srgb,var(--cs-green)_12%,transparent)]' : 'bg-black/20 opacity-60'}`}
                >
                  <span className="cs-label block">{label}</span>
                  <span className="mt-1 block text-xs text-white/75">{at ? fmtDate(at) : '—'}</span>
                </li>
              ))}
            </ol>

            <div className="rounded-xl bg-black/25 p-3 shadow-[inset_0_0_0_1px_var(--cs-line)]">
              <table className="w-full text-sm">
                <tbody>
                  {open.items.map((i) => (
                    <tr key={i.id} className="border-b border-white/5 last:border-0">
                      <td className="py-2 pr-2 tabular-nums text-gold">{i.quantity}×</td>
                      <td className="py-2">
                        {i.product_name}
                        {i.option_value ? (
                          <span className="text-white/50">
                            {' '}
                            · {i.option_label ? `${i.option_label} ` : ''}
                            {i.option_value}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2 text-right tabular-nums text-white/70">{peso(i.line_total)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td />
                    <td className="pt-3 font-semibold">Total</td>
                    <td className="pt-3 text-right text-base font-semibold tabular-nums text-gold">{peso(open.total_amount)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {open.payment_submitted_at || open.payment_ref || open.has_payment_proof ? (
              <div className="rounded-xl bg-[color-mix(in_srgb,var(--cs-green)_8%,transparent)] p-3 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--cs-green)_35%,transparent)]">
                <p className="flex items-center gap-2 text-sm font-semibold text-white/85">
                  <Receipt className="h-4 w-4 text-[var(--cs-green)]" /> Payment proof from buyer
                  {open.payment_submitted_at ? <span className="ml-auto text-xs font-normal text-white/45">{fmtDate(open.payment_submitted_at)}</span> : null}
                </p>
                {open.payment_ref ? (
                  <p className="mt-2 text-sm">
                    <span className="text-white/50">Reference no.</span> <span className="font-mono text-gold">{open.payment_ref}</span>
                  </p>
                ) : null}
                {open.payment_proof_url ? (
                  <a href={open.payment_proof_url} target="_blank" rel="noreferrer" className="mt-2 block w-fit">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={open.payment_proof_url} alt="Payment receipt" className="max-h-64 rounded-xl ring-1 ring-white/10" />
                    <span className="mt-1 block text-xs text-gold hover:underline">Open full size</span>
                  </a>
                ) : open.has_payment_proof ? (
                  <p className="mt-2 text-xs text-white/50">Screenshot uploaded, but the link could not be created. Refresh the page.</p>
                ) : null}
                <p className="mt-2 text-xs text-white/45">Check it against your GCash/bank history before marking paid.</p>
              </div>
            ) : null}

            <dl className="cs-dl">
              <div className="is-wide">
                <dt>Chapter</dt>
                <dd>{open.buyer_chapter || '—'}</dd>
              </div>
              <div className="is-wide">
                <dt>DeMolay ID</dt>
                <dd>
                  {open.id_photo_url ? (
                    <a href={open.id_photo_url} target="_blank" rel="noreferrer" className="block w-fit">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={open.id_photo_url} alt={`DeMolay ID of ${open.brother_name}`} className="max-h-48 rounded-xl ring-1 ring-white/10" />
                      <span className="mt-1 block text-xs text-gold hover:underline">Open full size</span>
                    </a>
                  ) : open.has_id_photo ? (
                    <span className="text-white/50">Uploaded, but the link could not be created. Refresh the page.</span>
                  ) : (
                    <span className="text-white/40">Not provided</span>
                  )}
                </dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>
                  <a href={`mailto:${open.email}`} className="text-gold hover:underline">
                    {open.email}
                  </a>
                </dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>
                  {open.phone ? (
                    <a href={`tel:${open.phone}`} className="text-gold hover:underline">
                      {open.phone}
                    </a>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
              {open.notes ? (
                <div className="is-wide">
                  <dt>Buyer note</dt>
                  <dd className="rounded-xl bg-black/25 p-3 text-white/80">{open.notes}</dd>
                </div>
              ) : null}
              <div className="is-wide">
                <dt>Officer note (only admins see this)</dt>
                <dd>
                  <textarea
                    rows={2}
                    className="input w-full rounded-xl px-3 py-2 text-sm"
                    placeholder="e.g. Paid via GCash, ref 1234"
                    value={noteDraft?.id === open.id ? noteDraft.text : open.admin_note ?? ''}
                    onChange={(e) => setNoteDraft({ id: open.id, text: e.target.value })}
                  />
                  {noteDraft?.id === open.id && noteDraft.text !== (open.admin_note ?? '') ? (
                    <button type="button" className="cs-btn cs-btn-ghost cs-btn-sm mt-2" onClick={() => void saveNote()}>
                      Save note
                    </button>
                  ) : null}
                </dd>
              </div>
            </dl>
          </div>
        ) : null}
      </DetailsDrawer>

      <DashboardModal
        open={!!ask}
        onClose={() => !busy && setAsk(null)}
        title={ask ? `${ASK_COPY[ask.kind].title}${ask.ids.length > 1 ? ` · ${ask.ids.length} orders` : ''}` : ''}
        description={ask ? ASK_COPY[ask.kind].hint : ''}
        size="sm"
        footer={
          <>
            <AdminGhostButton type="button" disabled={busy} onClick={() => setAsk(null)}>
              Cancel
            </AdminGhostButton>
            <AdminPrimaryButton type="button" loading={busy} onClick={() => void confirmAsk()}>
              {ask ? ASK_COPY[ask.kind].action : ''}
            </AdminPrimaryButton>
          </>
        }
      >
        {ask ? (
          <div className="grid gap-3">
            {ask.kind !== 'update' ? (
              <label className="flex items-center gap-2 text-sm text-white/80">
                <input type="checkbox" className="accent-[#d4af37]" checked={askNotify} onChange={(e) => setAskNotify(e.target.checked)} />
                Email the buyer{ask.ids.length > 1 ? 's' : ''}
              </label>
            ) : null}
            {ask.kind === 'update' || askNotify ? (
              <textarea
                rows={3}
                autoFocus
                className="input w-full rounded-xl px-3 py-2 text-sm"
                placeholder={ASK_COPY[ask.kind].placeholder}
                value={askMessage}
                onChange={(e) => setAskMessage(e.target.value)}
              />
            ) : null}
          </div>
        ) : null}
      </DashboardModal>

      <ConfirmModal
        open={cancelIds.length > 0}
        onClose={() => !busy && setCancelIds([])}
        title="Cancel this order?"
        message="The items go back into stock and the order will not count toward the fundraiser. You can restore it later."
        confirmLabel="Cancel order"
        danger
        loading={busy}
        onConfirm={async () => {
          await setStatus(cancelIds, 'cancelled');
          setCancelIds([]);
        }}
      />
      <NewOrderModal open={newOrderOpen} drive={newOrderDrive} onClose={() => setNewOrderOpen(false)} onSaved={() => void refresh()} />
      {printOpen ? (
        <OrderPrintPreview
          onClose={() => setPrintOpen(false)}
          orders={orders}
          drives={drives}
          driveId={driveId}
          tab={tab}
        />
      ) : null}
    </>
  );
}
