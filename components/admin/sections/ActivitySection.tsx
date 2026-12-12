'use client';

import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DataList, type DataColumn } from '@/components/admin/ui/DataList';
import { PageHeader } from '@/components/admin/ui/PageHeader';
import { StatusChip, type ChipTone } from '@/components/admin/ui/StatusChip';
import { useQueryState } from '@/components/admin/ui/useQueryState';
import { formatRelativeTime } from '@/lib/formatRelativeTime';

type Entry = {
  id: number;
  admin_id: number | null;
  admin_name: string;
  action: string;
  entity: string;
  entity_id: number | null;
  summary: string;
  ip: string | null;
  created_at: string;
};

const ACTION: Record<string, { label: string; tone: ChipTone }> = {
  create: { label: 'Created', tone: 'green' },
  update: { label: 'Edited', tone: 'gold' },
  delete: { label: 'Deleted', tone: 'red' },
  status: { label: 'Status', tone: 'amber' },
  email: { label: 'Emailed', tone: 'muted' },
  login: { label: 'Signed in', tone: 'green' },
  login_failed: { label: 'Failed sign-in', tone: 'red' },
  logout: { label: 'Signed out', tone: 'muted' },
  export: { label: 'Downloaded', tone: 'amber' },
};

const ENTITY_LABEL: Record<string, string> = {
  event: 'Event',
  news: 'News',
  officer: 'Officer',
  petition: 'Member',
  order: 'Order',
  drive: 'Fundraiser',
  conclave: 'Conclave',
  fund_source: 'Income',
  disbursement: 'Expense',
  term: 'Term report',
  account: 'Account',
  site_content: 'Site content',
  session: 'Sign-in',
  backup: 'Database backup',
};

/** Filter areas match the sidebar groups. */
const TABS = ['all', 'chapter', 'finance', 'accounts', 'sessions'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, string> = {
  all: 'All',
  chapter: 'Chapter',
  finance: 'Finance',
  accounts: 'Accounts',
  sessions: 'Sign-ins',
};
const TAB_ENTITIES: Record<Exclude<Tab, 'all'>, string[]> = {
  chapter: ['petition', 'officer', 'event', 'term', 'news', 'site_content'],
  finance: ['drive', 'order', 'fund_source', 'disbursement'],
  accounts: ['account', 'backup'],
  sessions: ['session'],
};

const PAGE = 200;
const fullTime = (iso: string) =>
  new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });

/** Read-only log of who did what in the admin console, for accountability. */
export function ActivitySection() {
  const { params, set } = useQueryState();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const rawTab = params.get('area') as Tab | null;
  const tab: Tab = rawTab && TABS.includes(rawTab) ? rawTab : 'all';
  const userFilter = Number(params.get('user')) || 0;

  const load = useCallback(async (before?: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/activity?limit=${PAGE}${before ? `&before=${before}` : ''}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not load the activity log.');
      setEntries((prev) => (before ? [...prev, ...data.entries] : data.entries));
      setHasMore(Boolean(data.hasMore));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the activity log.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const users = useMemo(() => {
    const map = new Map<number, string>();
    for (const e of entries) if (e.admin_id) map.set(e.admin_id, e.admin_name || `#${e.admin_id}`);
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [entries]);

  const byUser = useMemo(() => (userFilter ? entries.filter((e) => e.admin_id === userFilter) : entries), [entries, userFilter]);
  const counts = useMemo(() => {
    const c = { all: byUser.length } as Record<Tab, number>;
    for (const t of TABS) if (t !== 'all') c[t] = byUser.filter((e) => TAB_ENTITIES[t].includes(e.entity)).length;
    return c;
  }, [byUser]);
  const rows = useMemo(() => (tab === 'all' ? byUser : byUser.filter((e) => TAB_ENTITIES[tab].includes(e.entity))), [byUser, tab]);

  const columns: DataColumn<Entry>[] = [
    {
      key: 'when',
      header: 'When',
      sortValue: (e) => e.id,
      render: (e) => (
        <span className="whitespace-nowrap text-xs text-white/60" title={fullTime(e.created_at)}>
          {formatRelativeTime(e.created_at)}
        </span>
      ),
    },
    {
      key: 'user',
      header: 'User',
      sortValue: (e) => (e.admin_name || '').toLowerCase(),
      render: (e) => (
        <span className="block min-w-0 max-w-[180px]">
          <span className="block truncate font-medium">{e.admin_name || (e.action === 'login_failed' ? 'Unknown' : 'System')}</span>
          {e.ip ? <span className="block truncate font-mono text-[10px] text-white/35">{e.ip}</span> : null}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (e) => {
        const a = ACTION[e.action] ?? { label: e.action, tone: 'muted' as ChipTone };
        return <StatusChip tone={a.tone}>{a.label}</StatusChip>;
      },
    },
    {
      key: 'item',
      header: 'Area',
      sortValue: (e) => e.entity,
      render: (e) => <span className="whitespace-nowrap text-white/70">{ENTITY_LABEL[e.entity] ?? e.entity}</span>,
    },
    {
      key: 'details',
      header: 'Details',
      render: (e) => <span className="block max-w-[420px] text-white/80">{e.summary}</span>,
    },
  ];

  return (
    <>
      <PageHeader
        kicker="System"
        title="Activity log"
        lead="Every change made in the admin console, with who made it and when. Entries cannot be edited or deleted."
        actions={
          <button type="button" className="cs-btn cs-btn-ghost" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        }
      />

      {error ? (
        <div className="cs-tile mb-[14px] px-4 py-3 text-sm text-rose-300 shadow-[inset_0_0_0_1px_rgba(244,63,94,0.3)]">{error}</div>
      ) : null}

      <DataList
        rows={rows}
        columns={columns}
        getRowId={(e) => e.id}
        searchText={(e) => `${e.admin_name} ${e.summary} ${ENTITY_LABEL[e.entity] ?? ''} ${ACTION[e.action]?.label ?? ''}`}
        searchPlaceholder="Search name, member, order code…"
        tabs={TABS.map((t) => ({ value: t, label: TAB_LABEL[t], count: counts[t] }))}
        activeTab={tab}
        onTabChange={(value) => set({ area: value === 'all' ? null : value })}
        toolbarExtra={
          users.length > 1 ? (
            <label className="cs-input">
              <select
                aria-label="Filter by user"
                value={userFilter || ''}
                onChange={(e) => set({ user: e.target.value || null })}
              >
                <option value="">All users</option>
                {users.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          ) : null
        }
        emptyTitle={loading ? 'Loading…' : 'No activity yet'}
        emptyDescription={loading ? undefined : 'Changes made in the admin console will appear here.'}
        pageSize={50}
      />

      {hasMore ? (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            className="cs-btn cs-btn-ghost"
            disabled={loading}
            onClick={() => void load(entries[entries.length - 1]?.id)}
          >
            {loading ? 'Loading…' : 'Load older entries'}
          </button>
        </div>
      ) : null}
    </>
  );
}
