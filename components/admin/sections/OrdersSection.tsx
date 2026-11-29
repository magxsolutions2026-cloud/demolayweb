'use client';

import { Ban, CheckCheck, ClipboardList, Download, FileText, HandCoins, PackageCheck, Timer, Undo2, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAdminData } from '@/components/admin/AdminDataProvider';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { useAdminToast } from '@/components/admin/ToastContext';
import { exportOrdersCsv, exportOrdersPdf, itemLabel, peso, pickupSummary } from '@/components/admin/funds/orderExports';
import { ADMIN_BASE } from '@/components/admin/shell/nav';
import type { CampaignOrderItem, OrderStatus } from '@/components/admin/types';
import { DataList, type DataColumn } from '@/components/admin/ui/DataList';
import { DetailsDrawer } from '@/components/admin/ui/DetailsDrawer';
import { KpiTile } from '@/components/admin/ui/KpiTile';
import { PageHeader } from '@/components/admin/ui/PageHeader';
import { StatusChip, toneFor } from '@/components/admin/ui/StatusChip';
import { useQueryState } from '@/components/admin/ui/useQueryState';
import { formatRelativeTime } from '@/lib/formatRelativeTime';

const TABS = ['pending', 'paid', 'claimed', 'cancelled', 'all'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, string> = {
  pending: 'To collect',
  paid: 'To hand over',
  claimed: 'Claimed',
  cancelled: 'Cancelled',
  all: 'All',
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
      <button type="button" className={`cs-btn cs-btn-primary${sm}`} onClick={() => onSet('claimed')}>
        <PackageCheck /> Mark claimed
      </button>
    );
  return null;
}

const PREVIOUS: Partial<Record<OrderStatus, OrderStatus>> = { paid: 'pending', claimed: 'paid', cancelled: 'pending' };

export function OrdersSection() {
  const { orders, updateOrders, landing } = useAdminData();
  const { toast } = useAdminToast();
  const { params, set } = useQueryState();
  const [selected, setSelected] = useState<number[]>([]);
  const [cancelIds, setCancelIds] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [noteDraft, setNoteDraft] = useState<{ id: number; text: string } | null>(null);
  const [exporting, setExporting] = useState(false);

  const driveId = Number(params.get('drive')) || null;
  const drives = useMemo(() => {
    const map = new Map<number, string>();
    for (const o of orders) map.set(o.campaign_id, o.campaign_name);
    return [...map.entries()].sort((a, b) => b[0] - a[0]);
  }, [orders]);

  const scoped = useMemo(() => (driveId ? orders.filter((o) => o.campaign_id === driveId) : orders), [orders, driveId]);

  const stats = useMemo(() => {
    const s = { pending: 0, paid: 0, claimed: 0, cancelled: 0, all: scoped.length, toCollect: 0, collected: 0 };
    for (const o of scoped) {
      s[o.status] += 1;
      if (o.status === 'pending') s.toCollect += o.total_amount;
      if (o.status === 'paid' || o.status === 'claimed') s.collected += o.total_amount;
    }
    return s;
  }, [scoped]);

  const rawTab = params.get('status') as Tab | null;
  const tab: Tab = rawTab && TABS.includes(rawTab) ? rawTab : stats.pending > 0 ? 'pending' : 'all';
  const rows = useMemo(() => (tab === 'all' ? scoped : scoped.filter((o) => o.status === tab)), [scoped, tab]);
  const pickup = useMemo(() => pickupSummary(tab === 'cancelled' ? [] : rows), [rows, tab]);

  const openId = Number(params.get('order')) || null;
  const open = openId ? orders.find((o) => o.id === openId) ?? null : null;
  const visibleSelection = selected.filter((id) => rows.some((r) => r.id === id));

  const setStatus = async (ids: number[], status: OrderStatus) => {
    if (ids.length === 0) return;
    setBusy(true);
    try {
      await updateOrders(ids, { status });
      setSelected([]);
      const noun = ids.length === 1 ? 'Order' : `${ids.length} orders`;
      toast('success', `${noun} marked ${status}.`);
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not update the order.');
    } finally {
      setBusy(false);
    }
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

  const exportTitle = `${driveId ? drives.find(([id]) => id === driveId)?.[1] ?? 'Drive' : 'All drives'} — ${TAB_LABEL[tab]} orders`;
  const runPdf = async () => {
    setExporting(true);
    try {
      await exportOrdersPdf(rows, exportTitle, landing.hero?.logo_url);
    } catch (e) {
      console.error(e);
      toast('error', 'Could not build the PDF.');
    } finally {
      setExporting(false);
    }
  };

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
    { key: 'status', header: 'Status', render: (o) => <StatusChip tone={toneFor(o.status)}>{o.status}</StatusChip> },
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

  return (
    <>
      <PageHeader
        kicker="Fundraising"
        title="Orders"
        lead="Mark an order paid when you receive the money, then claimed when the buyer gets the items."
        actions={
          <>
            <button type="button" className="cs-btn cs-btn-ghost" onClick={() => exportOrdersCsv(rows, exportTitle)} disabled={!rows.length}>
              <Download /> CSV
            </button>
            <button type="button" className="cs-btn cs-btn-ghost" onClick={() => void runPdf()} disabled={!rows.length || exporting}>
              <FileText /> {exporting ? 'Building…' : 'Print list'}
            </button>
          </>
        }
      />

      <div className="mb-[14px] grid grid-cols-2 gap-[14px] xl:grid-cols-4">
        <KpiTile
          label="To collect"
          value={stats.pending}
          note={`${peso(stats.toCollect)} unpaid`}
          icon={Timer}
          color="var(--cs-amber)"
          href={`${ADMIN_BASE}/orders?status=pending${driveId ? `&drive=${driveId}` : ''}`}
        />
        <KpiTile
          label="To hand over"
          value={stats.paid}
          note="Paid, not yet claimed"
          icon={HandCoins}
          href={`${ADMIN_BASE}/orders?status=paid${driveId ? `&drive=${driveId}` : ''}`}
        />
        <KpiTile
          label="Claimed"
          value={stats.claimed}
          note="Done"
          icon={PackageCheck}
          color="var(--cs-green)"
          href={`${ADMIN_BASE}/orders?status=claimed${driveId ? `&drive=${driveId}` : ''}`}
        />
        <KpiTile
          label="Collected"
          value={peso(stats.collected)}
          note="Paid + claimed orders"
          icon={Wallet}
          color="var(--cs-green)"
          href={`${ADMIN_BASE}/orders?status=all${driveId ? `&drive=${driveId}` : ''}`}
        />
      </div>

      {pickup.length > 0 ? (
        <details className="cs-tile mb-[14px] p-4" open={tab === 'paid'}>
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
            {tab !== 'paid' && tab !== 'claimed' ? (
              <button type="button" className="cs-btn cs-btn-ok cs-btn-sm" disabled={busy} onClick={() => void setStatus(visibleSelection, 'paid')}>
                <Wallet /> Mark paid
              </button>
            ) : null}
            {tab !== 'claimed' ? (
              <button type="button" className="cs-btn cs-btn-primary cs-btn-sm" disabled={busy} onClick={() => void setStatus(visibleSelection, 'claimed')}>
                <CheckCheck /> Mark claimed
              </button>
            ) : null}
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
        toolbarExtra={
          drives.length > 1 ? (
            <label className="cs-input !w-auto">
              <select
                value={driveId ?? ''}
                onChange={(e) => set({ drive: e.target.value || null, order: null })}
                className="bg-transparent text-sm outline-none"
                aria-label="Filter by drive"
              >
                <option value="">All drives</option>
                {drives.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          ) : null
        }
        onRowClick={(o) => set({ order: String(o.id) })}
        activeRowId={openId}
        selection={tab === 'claimed' || tab === 'cancelled' ? undefined : { ids: visibleSelection, onChange: setSelected }}
        rowActions={(o) => <NextStep order={o} onSet={(s) => void setStatus([o.id], s)} />}
        emptyTitle={tab === 'pending' ? 'Nothing to collect' : 'No orders here'}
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
        chip={open ? <StatusChip tone={toneFor(open.status)}>{open.status}</StatusChip> : null}
        footer={
          open ? (
            <>
              <NextStep order={open} size="md" onSet={(s) => void setStatus([open.id], s)} />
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
            <ol className="grid grid-cols-3 gap-2 text-center">
              {(
                [
                  ['Ordered', open.created_at],
                  ['Paid', open.paid_at],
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

      <ConfirmModal
        open={cancelIds.length > 0}
        onClose={() => !busy && setCancelIds([])}
        title="Cancel this order?"
        message="The items go back into stock and the order will not count toward the drive. You can restore it later."
        confirmLabel="Cancel order"
        danger
        loading={busy}
        onConfirm={async () => {
          await setStatus(cancelIds, 'cancelled');
          setCancelIds([]);
        }}
      />
    </>
  );
}
