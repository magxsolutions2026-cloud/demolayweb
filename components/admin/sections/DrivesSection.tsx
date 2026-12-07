'use client';

import { ExternalLink, HandHeart, Pencil, Plus, Printer, ReceiptText, ShoppingBag, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { sendJson, useAdminData } from '@/components/admin/AdminDataProvider';
import { AdminIconButton } from '@/components/admin/AdminIconButton';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { useAdminToast } from '@/components/admin/ToastContext';
import { peso } from '@/components/admin/funds/orderExports';
import { FundraiserReportPrintPreview } from '@/components/admin/print/FundraiserReportPrintPreview';
import { ADMIN_BASE } from '@/components/admin/shell/nav';
import type { CampaignItem } from '@/components/admin/types';
import { DataList, type DataColumn } from '@/components/admin/ui/DataList';
import { PageHeader } from '@/components/admin/ui/PageHeader';
import { StatusChip, toneFor } from '@/components/admin/ui/StatusChip';
import { useQueryState } from '@/components/admin/ui/useQueryState';
import { framedBackgroundStyle } from '@/lib/imageFraming';
import { DriveFormModal } from './DriveFormModal';

const TABS = ['active', 'draft', 'completed', 'all'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, string> = { active: 'Active', draft: 'Drafts', completed: 'Completed', all: 'All' };

const fmt = (ymd: string) => new Date(`${ymd.slice(0, 10)}T00:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });

export function DrivesSection() {
  const { fundsRefreshSignal, canDelete } = useAdminData();
  const { toast } = useAdminToast();
  const { params, set } = useQueryState();
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingDelete, setPendingDelete] = useState<CampaignItem | null>(null);
  const [reportFor, setReportFor] = useState<CampaignItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/funds/campaigns', { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not load fundraisers.');
      setCampaigns(data.campaigns || []);
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not load fundraisers.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load, fundsRefreshSignal]);

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { active: 0, draft: 0, completed: 0, all: campaigns.length };
    for (const x of campaigns) c[x.status] += 1;
    return c;
  }, [campaigns]);

  const rawTab = params.get('status') as Tab | null;
  const tab: Tab = rawTab && TABS.includes(rawTab) ? rawTab : 'all';
  const rows = useMemo(() => (tab === 'all' ? campaigns : campaigns.filter((c) => c.status === tab)), [campaigns, tab]);

  const editId = Number(params.get('edit')) || null;
  const editing = editId ? campaigns.find((c) => c.id === editId) ?? null : null;
  const formOpen = params.get('new') === '1' || !!editing;

  const runDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await sendJson(`/api/admin/funds/campaigns/${pendingDelete.id}`, 'DELETE', {}, 'Could not delete the fundraiser.');
      toast('success', `Deleted “${pendingDelete.name}”.`);
      setPendingDelete(null);
      void load();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not delete the fundraiser.');
    } finally {
      setDeleting(false);
    }
  };

  const columns: DataColumn<CampaignItem>[] = [
    {
      key: 'name',
      header: 'Fundraiser',
      sortValue: (c) => c.name.toLowerCase(),
      render: (c) => {
        const cover = c.image_urls[0] || c.products.find((p) => p.image_urls[0])?.image_urls[0];
        const Icon = c.campaign_type === 'sale' ? ShoppingBag : HandHeart;
        return (
          <span className="flex min-w-0 items-center gap-3">
            <span
              className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-black/30 bg-cover bg-center shadow-[inset_0_0_0_1px_var(--cs-line)]"
              style={cover ? framedBackgroundStyle(cover) : undefined}
            >
              {cover ? null : <Icon className="h-5 w-5 text-gold/70" />}
            </span>
            <span className="min-w-0 max-w-[260px]">
              <span className="block truncate font-medium">{c.name}</span>
              <span className="block truncate text-xs text-white/45">
                {c.campaign_type === 'sale'
                  ? (() => {
                      const p = c.products.find((x) => x.is_active) ?? c.products[0];
                      return p ? `${p.name} · ${peso(p.price)} · ${c.items_sold} sold` : 'No product yet';
                    })()
                  : 'Donation fundraiser'}
              </span>
            </span>
          </span>
        );
      },
    },
    {
      key: 'window',
      header: 'Orders open',
      sortValue: (c) => c.start_date,
      render: (c) => (
        <span className="text-xs text-white/65">
          {fmt(c.start_date)} – {fmt(c.end_date)}
        </span>
      ),
    },
    {
      key: 'progress',
      header: 'Raised',
      sortValue: (c) => c.raised,
      render: (c) => {
        const pct = c.goal_amount > 0 ? Math.min(100, Math.round((c.raised / c.goal_amount) * 100)) : 0;
        return (
          <span className="block w-40">
            <span className="flex justify-between text-xs">
              <span className="tabular-nums">{peso(c.raised)}</span>
              <span className="text-white/45">{pct}%</span>
            </span>
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/10">
              <span className="block h-full rounded-full bg-[image:var(--cs-grad)]" style={{ width: `${pct}%` }} />
            </span>
          </span>
        );
      },
    },
    {
      key: 'expenses',
      header: 'Expenses',
      sortValue: (c) => c.expenses,
      render: (c) => <span className="tabular-nums text-white/70">{c.expenses > 0 ? peso(c.expenses) : '—'}</span>,
    },
    {
      key: 'profit',
      header: 'Profit',
      sortValue: (c) => c.raised - c.expenses,
      render: (c) => {
        const profit = c.raised - c.expenses;
        return (
          <span className={`font-semibold tabular-nums ${profit >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
            {profit < 0 ? '−' : ''}
            {peso(Math.abs(profit))}
          </span>
        );
      },
    },
    {
      key: 'orders',
      header: 'Orders',
      sortValue: (c) => c.order_count,
      render: (c) =>
        c.campaign_type === 'sale' ? (
          <span className="flex items-center gap-2 text-sm tabular-nums">
            {c.order_count}
            {c.pending_count > 0 ? (
              <Link
                href={`${ADMIN_BASE}/orders?drive=${c.id}&status=pending`}
                onClick={(e) => e.stopPropagation()}
                title="See unpaid orders"
                className="rounded-full hover:brightness-125"
              >
                <StatusChip tone="amber">{c.pending_count} unpaid</StatusChip>
              </Link>
            ) : null}
          </span>
        ) : (
          <span className="text-white/35">—</span>
        ),
    },
    { key: 'status', header: 'Status', render: (c) => <StatusChip tone={toneFor(c.status)}>{c.status}</StatusChip> },
  ];

  return (
    <>
      <PageHeader
        kicker="Fundraising"
        title="Fundraisers"
        lead="One fundraiser, one product. Active sales appear on the home page automatically."
        meta={
          <>
            <StatusChip tone="green">{counts.active} active</StatusChip>
            <StatusChip tone="muted">{counts.draft} drafts</StatusChip>
          </>
        }
        actions={
          <button type="button" className="cs-btn cs-btn-primary" onClick={() => set({ new: '1', edit: null })}>
            <Plus /> New fundraiser
          </button>
        }
      />

      <DataList
        rows={rows}
        columns={columns}
        getRowId={(c) => c.id}
        searchText={(c) => `${c.name} ${c.summary ?? ''} ${c.products.map((p) => p.name).join(' ')}`}
        searchPlaceholder="Search fundraisers or products…"
        tabs={TABS.map((t) => ({ value: t, label: TAB_LABEL[t], count: counts[t] }))}
        activeTab={tab}
        onTabChange={(value) => set({ status: value })}
        onRowClick={(c) => set({ edit: String(c.id), new: null })}
        activeRowId={editId}
        rowActions={(c) => (
          <>
            {c.campaign_type === 'sale' ? (
              <Link
                href={`${ADMIN_BASE}/orders?drive=${c.id}&status=${c.pending_count > 0 ? 'pending' : 'all'}`}
                className="cs-icon-btn !h-8 !w-8"
                title={c.pending_count > 0 ? `View orders · ${c.pending_count} unpaid` : 'View orders'}
                aria-label={c.pending_count > 0 ? `View orders, ${c.pending_count} unpaid` : 'View orders'}
              >
                <ReceiptText />
                {c.pending_count > 0 ? <b className="cs-dot">{c.pending_count > 99 ? '99+' : c.pending_count}</b> : null}
              </Link>
            ) : null}
            {c.campaign_type === 'sale' && c.slug && c.status !== 'draft' ? (
              <a href={`/shop/${c.slug}`} target="_blank" rel="noreferrer" className="cs-icon-btn !h-8 !w-8" title="Open public page" aria-label="Open public page">
                <ExternalLink />
              </a>
            ) : null}
            <AdminIconButton label="Print report" onClick={() => setReportFor(c)}>
              <Printer />
            </AdminIconButton>
            <AdminIconButton label="Edit fundraiser" onClick={() => set({ edit: String(c.id), new: null })}>
              <Pencil />
            </AdminIconButton>
            {canDelete ? (
              <AdminIconButton label="Delete fundraiser" destructive onClick={() => setPendingDelete(c)}>
                <Trash2 />
              </AdminIconButton>
            ) : null}
          </>
        )}
        emptyTitle={loading ? 'Loading fundraisers…' : 'No fundraisers yet'}
        emptyDescription={loading ? undefined : 'Create a fundraiser, add the products you are selling, and open orders.'}
      />

      {reportFor ? <FundraiserReportPrintPreview campaign={reportFor} onClose={() => setReportFor(null)} /> : null}
      {formOpen ? (
        <DriveFormModal
          key={editing ? `edit-${editing.id}` : 'new'}
          campaign={editing}
          onClose={() => set({ new: null, edit: null })}
          onSaved={() => void load()}
        />
      ) : null}

      <ConfirmModal
        open={!!pendingDelete}
        onClose={() => !deleting && setPendingDelete(null)}
        title="Delete this fundraiser?"
        message={
          pendingDelete
            ? pendingDelete.order_count > 0
              ? `“${pendingDelete.name}” has orders, so it cannot be deleted. Set its status to Completed instead.`
              : `“${pendingDelete.name}” and its products will be removed for good.`
            : ''
        }
        confirmLabel="Delete"
        danger
        loading={deleting}
        onConfirm={runDelete}
      />
    </>
  );
}
