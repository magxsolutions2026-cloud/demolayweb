'use client';

import { Check, Plus, ShieldCheck, Trash2, Undo2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAdminData, type PetitionerStatus } from '@/components/admin/AdminDataProvider';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import type { PetitionerItem } from '@/components/admin/types';
import { DataList, type DataColumn } from '@/components/admin/ui/DataList';
import { DetailsDrawer } from '@/components/admin/ui/DetailsDrawer';
import { PageHeader } from '@/components/admin/ui/PageHeader';
import { StatusChip, toneFor } from '@/components/admin/ui/StatusChip';
import { useQueryState } from '@/components/admin/ui/useQueryState';
import { formatRelativeTime } from '@/lib/formatRelativeTime';
import { AddMemberModal } from './AddMemberModal';

const TABS = ['pending', 'approved', 'initiated', 'all'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, string> = { pending: 'Pending', approved: 'Petitioners', initiated: 'Sir Knights', all: 'All' };
/** DB status -> what admins see. Approved = petitioner; Initiated = passed initiation, a Sir Knight. */
const STATUS_LABEL: Record<string, string> = { pending: 'Pending', approved: 'Petitioner', initiated: 'Sir Knight' };
const statusLabel = (status: string) => STATUS_LABEL[status.toLowerCase()] ?? status;

const initialOf = (name: string) => name.trim().charAt(0).toUpperCase() || '?';
const formatDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

function StatusActions({
  member,
  onSet,
  onDelete,
  size = 'sm',
}: {
  member: PetitionerItem;
  onSet: (status: PetitionerStatus) => void;
  /** Omitted for Standard users, who cannot delete. */
  onDelete?: () => void;
  size?: 'sm' | 'md';
}) {
  const sm = size === 'sm' ? ' cs-btn-sm' : '';
  const status = member.status.toLowerCase();
  return (
    <>
      {status === 'pending' ? (
        <button type="button" className={`cs-btn cs-btn-ok${sm}`} onClick={() => onSet('Approved')}>
          <Check /> Approve
        </button>
      ) : null}
      {status === 'approved' ? (
        <button type="button" className={`cs-btn cs-btn-ok${sm}`} onClick={() => onSet('Initiated')}>
          <ShieldCheck /> {size === 'md' ? 'Mark as Sir Knight' : 'Sir Knight'}
        </button>
      ) : null}
      {status === 'initiated' && size === 'md' ? (
        <button type="button" className="cs-btn cs-btn-ghost" onClick={() => onSet('Approved')}>
          <Undo2 /> Back to petitioner
        </button>
      ) : null}
      {status === 'approved' && size === 'md' ? (
        <button type="button" className="cs-btn cs-btn-ghost" onClick={() => onSet('Pending')}>
          <Undo2 /> Back to pending
        </button>
      ) : null}
      {onDelete ? (
        <button
          type="button"
          className={`cs-btn cs-btn-danger${sm}`}
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          aria-label={`Delete ${member.name}`}
        >
          <Trash2 /> {size === 'md' ? 'Delete' : null}
        </button>
      ) : null}
    </>
  );
}

/** Editable year for a Sir Knight; saves on button click or Enter. */
function DegreeYearField({ value, onSave }: { value: number | null; onSave: (year: number | null) => void }) {
  const [draft, setDraft] = useState(value?.toString() ?? '');
  const next = draft.trim() === '' ? null : Number(draft);
  const changed = next !== value;
  const save = () => {
    if (changed) onSave(next);
  };
  return (
    <div className="flex items-center gap-2">
      <label className="cs-input w-32">
        <input
          type="number"
          inputMode="numeric"
          min={1919}
          max={new Date().getFullYear() + 1}
          placeholder="Year"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          aria-label="DeMolay Degree Year"
        />
      </label>
      <button type="button" className="cs-btn cs-btn-ok cs-btn-sm" disabled={!changed} onClick={save}>
        Save
      </button>
    </div>
  );
}

/** Petitions, approved petitioners and Sir Knights in one list: status tabs, bulk actions, and a details drawer. */
export function MembersSection() {
  const { petitioners, setPetitionerStatus, setPetitionerDegreeYear, deletePetitioners, canDelete } = useAdminData();
  const { params, set } = useQueryState();
  const [selected, setSelected] = useState<number[]>([]);
  const [confirm, setConfirm] = useState<{ ids: number[]; status: PetitionerStatus } | null>(null);
  const [toDelete, setToDelete] = useState<number[] | null>(null);
  const [adding, setAdding] = useState(false);

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { pending: 0, approved: 0, initiated: 0, all: petitioners.length };
    for (const p of petitioners) {
      const s = p.status.toLowerCase() as Tab;
      if (s in c) c[s] += 1;
    }
    return c;
  }, [petitioners]);

  const rawTab = params.get('status') as Tab | null;
  const tab: Tab = rawTab && TABS.includes(rawTab) ? rawTab : counts.pending > 0 ? 'pending' : 'all';
  const rows = useMemo(
    () =>
      [...(tab === 'all' ? petitioners : petitioners.filter((p) => p.status.toLowerCase() === tab))].sort(
        (a, b) => new Date(b.submitted_at ?? 0).getTime() - new Date(a.submitted_at ?? 0).getTime() || b.id - a.id,
      ),
    [petitioners, tab],
  );

  const openId = Number(params.get('open')) || null;
  const open = openId ? petitioners.find((p) => p.id === openId) ?? null : null;
  const visibleSelection = selected.filter((id) => rows.some((r) => r.id === id));

  const apply = (ids: number[], status: PetitionerStatus) => {
    setSelected([]);
    void setPetitionerStatus(ids, status);
  };
  /** Bulk approvals ask first; approving one petition (which emails the parent) is a single clear click. */
  const decide = (ids: number[], status: PetitionerStatus) => {
    if (status === 'Approved' && ids.length > 1) setConfirm({ ids, status });
    else apply(ids, status);
  };

  const columns: DataColumn<PetitionerItem>[] = [
    {
      key: 'name',
      header: 'Member',
      sortValue: (r) => r.name.toLowerCase(),
      render: (r) => (
        <div className="flex min-w-0 items-center gap-3">
          <span className="cs-avatar-sm">{initialOf(r.name)}</span>
          <span className="min-w-0">
            <span className="block truncate font-medium">{r.name}</span>
            <span className="block truncate text-xs text-white/45">{r.email}</span>
          </span>
        </div>
      ),
    },
    { key: 'school', header: 'School', sortValue: (r) => r.school ?? '', render: (r) => <span className="text-white/70">{r.school || '—'}</span> },
    { key: 'age', header: 'Age', sortValue: (r) => Number(r.age) || 0, render: (r) => <span className="tabular-nums">{r.age}</span> },
    {
      key: 'degreeYear',
      header: 'DeMolay Degree Year',
      sortValue: (r) => r.degree_year ?? 0,
      render: (r) => <span className="tabular-nums text-white/70">{r.degree_year ?? '—'}</span>,
    },
    { key: 'status', header: 'Status', render: (r) => <StatusChip tone={toneFor(r.status)}>{statusLabel(r.status)}</StatusChip> },
  ];

  return (
    <>
      <PageHeader
        kicker="Members"
        title="Members & petitions"
        lead="Approve petitions, then mark petitioners as Sir Knights once they pass initiation. Click a row to see the full petition."
        meta={
          <>
            <StatusChip tone="amber">{counts.pending} pending</StatusChip>
            <StatusChip>{counts.approved} {counts.approved === 1 ? 'petitioner' : 'petitioners'}</StatusChip>
            <StatusChip tone="green">{counts.initiated} {counts.initiated === 1 ? 'Sir Knight' : 'Sir Knights'}</StatusChip>
          </>
        }
        actions={
          <button type="button" className="cs-btn cs-btn-primary" onClick={() => setAdding(true)}>
            <Plus /> Add member
          </button>
        }
      />

      {adding ? <AddMemberModal initialKind={tab === 'approved' ? 'Approved' : 'Initiated'} onClose={() => setAdding(false)} /> : null}

      {visibleSelection.length > 0 ? (
        <div className="cs-tile mb-3 flex flex-wrap items-center gap-3 px-4 py-3 shadow-[inset_0_0_0_1px_var(--cs-edge)]">
          <span className="cs-label !text-gold">{visibleSelection.length} selected</span>
          <div className="ml-auto flex flex-wrap gap-2">
            {tab === 'approved' ? (
              <button type="button" className="cs-btn cs-btn-ok cs-btn-sm" onClick={() => decide(visibleSelection, 'Initiated')}>
                <ShieldCheck /> Mark as Sir Knights
              </button>
            ) : tab === 'pending' ? (
              <button type="button" className="cs-btn cs-btn-ok cs-btn-sm" onClick={() => decide(visibleSelection, 'Approved')}>
                <Check /> Approve all
              </button>
            ) : null}
            {canDelete ? (
              <button type="button" className="cs-btn cs-btn-danger cs-btn-sm" onClick={() => setToDelete(visibleSelection)}>
                <Trash2 /> Delete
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
        getRowId={(r) => r.id}
        searchText={(r) => `${r.name} ${r.email} ${r.school} ${r.phone} ${r.address}`}
        searchPlaceholder="Search name, email, school…"
        tabs={TABS.map((t) => ({ value: t, label: TAB_LABEL[t], count: counts[t] }))}
        activeTab={tab}
        onTabChange={(value) => {
          setSelected([]);
          set({ status: value, open: null });
        }}
        onRowClick={(r) => set({ open: String(r.id) })}
        activeRowId={openId}
        selection={{ ids: visibleSelection, onChange: setSelected }}
        rowActions={(r) => <StatusActions member={r} onSet={(s) => decide([r.id], s)} onDelete={canDelete ? () => setToDelete([r.id]) : undefined} />}
        emptyTitle={tab === 'pending' ? 'All caught up' : 'No members here'}
        emptyDescription={
          tab === 'pending' ? 'New petitions from the public form will appear here.' : 'Members with this status will appear here.'
        }
      />

      <DetailsDrawer
        open={!!open}
        onClose={() => set({ open: null })}
        title={open?.name ?? ''}
        subtitle={open ? `Petition #${open.id} · submitted ${formatDate(open.submitted_at)}` : ''}
        avatar={open ? <span className="cs-avatar-sm !h-12 !w-12 !text-base">{initialOf(open.name)}</span> : null}
        chip={open ? <StatusChip tone={toneFor(open.status)}>{statusLabel(open.status)}</StatusChip> : null}
        footer={open ? <StatusActions member={open} size="md" onSet={(s) => decide([open.id], s)} onDelete={canDelete ? () => setToDelete([open.id]) : undefined} /> : null}
      >
        {open ? (
          <dl className="cs-dl">
            <div>
              <dt>Email</dt>
              <dd>
                {open.email ? (
                  <a href={`mailto:${open.email}`} className="text-gold hover:underline">
                    {open.email}
                  </a>
                ) : (
                  '—'
                )}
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
            {open.status.toLowerCase() === 'initiated' ? (
              <div className="is-wide">
                <dt>DeMolay Degree Year</dt>
                <dd>
                  <DegreeYearField
                    key={`${open.id}-${open.degree_year ?? ''}`}
                    value={open.degree_year ?? null}
                    onSave={(year) => void setPetitionerDegreeYear(open.id, year)}
                  />
                </dd>
              </div>
            ) : null}
            <div>
              <dt>Submitted</dt>
              <dd title={formatDate(open.submitted_at)}>{formatRelativeTime(open.submitted_at)}</dd>
            </div>
            <div>
              <dt>Age</dt>
              <dd>{open.age}</dd>
            </div>
            <div>
              <dt>School</dt>
              <dd>{open.school || '—'}</dd>
            </div>
            <div className="is-wide">
              <dt>Address</dt>
              <dd>{open.address || '—'}</dd>
            </div>
            <div className="is-wide">
              <dt>Why they want to join</dt>
              <dd className="rounded-xl bg-black/25 p-3 text-white/80">{open.reason || '—'}</dd>
            </div>
          </dl>
        ) : null}
      </DetailsDrawer>

      <ConfirmModal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title="Approve petitions?"
        message={confirm ? `Approve ${confirm.ids.length} petitions? Each petitioner will be emailed the parent consent form.` : ''}
        confirmLabel="Approve all"
        onConfirm={() => {
          if (confirm) apply(confirm.ids, confirm.status);
          setConfirm(null);
        }}
      />

      <ConfirmModal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={toDelete && toDelete.length > 1 ? `Delete ${toDelete.length} records?` : 'Delete this record?'}
        message="This permanently removes the petition and its details. It cannot be undone."
        confirmLabel="Delete"
        danger
        onConfirm={() => {
          if (toDelete) {
            if (open && toDelete.includes(open.id)) set({ open: null });
            setSelected([]);
            void deletePetitioners(toDelete);
          }
          setToDelete(null);
        }}
      />
    </>
  );
}
