'use client';

import { ExternalLink, Landmark, Pencil, Plus, Trash2, UsersRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { sendJson, useAdminData } from '@/components/admin/AdminDataProvider';
import { AdminIconButton } from '@/components/admin/AdminIconButton';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { useAdminToast } from '@/components/admin/ToastContext';
import { peso } from '@/components/admin/funds/orderExports';
import { ADMIN_BASE } from '@/components/admin/shell/nav';
import { DataList, type DataColumn } from '@/components/admin/ui/DataList';
import { PageHeader } from '@/components/admin/ui/PageHeader';
import { StatusChip } from '@/components/admin/ui/StatusChip';
import { useQueryState } from '@/components/admin/ui/useQueryState';
import { ConclaveFormModal } from './ConclaveFormModal';
import { fmtDay, LEVEL_LABEL, type ConclaveItem, type ConclaveLevel } from './types';
import { onlineDeadlinePassed } from '@/lib/conclaveTarget';

type Tab = 'all' | ConclaveLevel;
const TABS: Tab[] = ['all', 'national', 'luzon_jurisdictional', 'region_ii'];
const TAB_LABEL: Record<Tab, string> = { all: 'All', national: 'National', luzon_jurisdictional: 'Luzon Jurisdictional', region_ii: 'Region II' };

/** Conclaves the chapter hosts, with registered chapters, delegates and money collected. */
export function ConclavesSection() {
  const router = useRouter();
  const { fundsRefreshSignal, canDelete } = useAdminData();
  const { toast } = useAdminToast();
  const { params, set } = useQueryState();
  const [conclaves, setConclaves] = useState<ConclaveItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingDelete, setPendingDelete] = useState<ConclaveItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/conclaves', { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not load conclaves.');
      setConclaves(data.conclaves || []);
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not load conclaves.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load, fundsRefreshSignal]);

  const rawTab = params.get('level') as Tab | null;
  const tab: Tab = rawTab && TABS.includes(rawTab) ? rawTab : 'all';
  const rows = useMemo(() => (tab === 'all' ? conclaves : conclaves.filter((c) => c.level === tab)), [conclaves, tab]);
  const counts = useMemo(() => {
    const c = { all: conclaves.length, national: 0, luzon_jurisdictional: 0, region_ii: 0 } as Record<Tab, number>;
    for (const x of conclaves) c[x.level] += 1;
    return c;
  }, [conclaves]);
  const unpaid = conclaves.reduce((n, c) => n + c.pending, 0);

  const editId = Number(params.get('edit')) || null;
  const editing = editId ? conclaves.find((c) => c.id === editId) ?? null : null;
  const formOpen = params.get('new') === '1' || !!editing;

  const runDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await sendJson(`/api/admin/conclaves/${pendingDelete.id}`, 'DELETE', {}, 'Could not delete the conclave.');
      toast('success', `Deleted “${pendingDelete.name}”.`);
      setPendingDelete(null);
      void load();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not delete the conclave.');
    } finally {
      setDeleting(false);
    }
  };

  const columns: DataColumn<ConclaveItem>[] = [
    {
      key: 'name',
      header: 'Conclave',
      sortValue: (c) => c.name.toLowerCase(),
      render: (c) => (
        <span className="flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-black/30 shadow-[inset_0_0_0_1px_var(--cs-line)]">
            <Landmark className="h-5 w-5 text-gold/70" />
          </span>
          <span className="min-w-0 max-w-[280px]">
            <span className="block truncate font-medium">{c.name}</span>
            <span className="block truncate text-xs text-white/45">
              {LEVEL_LABEL[c.level]}
              {c.venue ? ` · ${c.venue}` : ''}
            </span>
          </span>
        </span>
      ),
    },
    {
      key: 'dates',
      header: 'Dates',
      sortValue: (c) => c.start_date,
      render: (c) => (
        <span className="text-xs text-white/65">
          {fmtDay(c.start_date)}
          {c.end_date !== c.start_date ? ` – ${fmtDay(c.end_date)}` : ''}
        </span>
      ),
    },
    {
      key: 'chapters',
      header: 'Chapters',
      sortValue: (c) => c.chapters,
      render: (c) => (
        <span className="text-sm tabular-nums">
          {c.chapters} <span className="text-white/45">· {c.delegates} delegates</span>
        </span>
      ),
    },
    {
      key: 'collected',
      header: 'Collected',
      sortValue: (c) => c.collected,
      render: (c) => {
        const pct = c.expected > 0 ? Math.min(100, Math.round((c.collected / c.expected) * 100)) : 0;
        return (
          <span className="block w-40">
            <span className="flex justify-between text-xs">
              <span className="tabular-nums">{peso(c.collected)}</span>
              <span className="text-white/45">of {peso(c.expected)}</span>
            </span>
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/10">
              <span className="block h-full rounded-full bg-[image:var(--cs-grad)]" style={{ width: `${pct}%` }} />
            </span>
          </span>
        );
      },
    },
    {
      key: 'status',
      header: 'Sign-up',
      render: (c) =>
        c.pending > 0 ? (
          <StatusChip tone="amber">{c.pending} unpaid</StatusChip>
        ) : (
          c.registration_open && onlineDeadlinePassed(c) ? (
          <StatusChip tone="muted">Walk-in only</StatusChip>
        ) : (
          <StatusChip tone={c.registration_open ? 'green' : 'muted'}>{c.registration_open ? 'Open' : 'Closed'}</StatusChip>
        )
        ),
    },
  ];

  const open = (c: ConclaveItem) => router.push(`${ADMIN_BASE}/conclaves/${c.id}`);

  return (
    <>
      <PageHeader
        kicker="Finance"
        title="Conclaves"
        lead="Conclaves our chapter hosts. Track every visiting chapter, its delegates, early bird and walk-in payments."
        meta={unpaid > 0 ? <StatusChip tone="amber">{unpaid} unpaid registrations</StatusChip> : undefined}
        actions={
          <button type="button" className="cs-btn cs-btn-primary" onClick={() => set({ new: '1', edit: null })}>
            <Plus /> Host a conclave
          </button>
        }
      />

      <DataList
        rows={rows}
        columns={columns}
        getRowId={(c) => c.id}
        searchText={(c) => `${c.name} ${c.venue ?? ''} ${LEVEL_LABEL[c.level]}`}
        searchPlaceholder="Search conclaves…"
        tabs={TABS.map((t) => ({ value: t, label: TAB_LABEL[t], count: counts[t] }))}
        activeTab={tab}
        onTabChange={(value) => set({ level: value === 'all' ? null : value })}
        onRowClick={open}
        rowActions={(c) => (
          <>
            <AdminIconButton label="Registrations" onClick={() => open(c)}>
              <UsersRound />
            </AdminIconButton>
            {c.registration_open ? (
              <a href={`/conclave/${c.slug}`} target="_blank" rel="noreferrer" className="cs-icon-btn !h-8 !w-8" title="Open sign-up page" aria-label="Open sign-up page">
                <ExternalLink />
              </a>
            ) : null}
            <AdminIconButton label="Edit conclave" onClick={() => set({ edit: String(c.id), new: null })}>
              <Pencil />
            </AdminIconButton>
            {canDelete ? (
              <AdminIconButton label="Delete conclave" destructive onClick={() => setPendingDelete(c)}>
                <Trash2 />
              </AdminIconButton>
            ) : null}
          </>
        )}
        emptyTitle={loading ? 'Loading conclaves…' : 'No conclaves yet'}
        emptyDescription={loading ? undefined : 'When the chapter hosts a National, Luzon Jurisdictional or Region II Conclave, add it here.'}
      />

      {formOpen ? (
        <ConclaveFormModal
          key={editing ? `edit-${editing.id}` : 'new'}
          conclave={editing}
          onClose={() => set({ new: null, edit: null })}
          onSaved={() => void load()}
        />
      ) : null}

      <ConfirmModal
        open={!!pendingDelete}
        onClose={() => !deleting && setPendingDelete(null)}
        title="Delete this conclave?"
        message={
          pendingDelete
            ? pendingDelete.chapters > 0 || pendingDelete.pending > 0
              ? `“${pendingDelete.name}” has registrations, so it cannot be deleted. Close its sign-up instead.`
              : `“${pendingDelete.name}” will be removed for good.`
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
