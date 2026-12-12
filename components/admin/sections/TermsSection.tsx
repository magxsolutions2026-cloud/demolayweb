'use client';

import { Crown, Plus, Search, Star, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { sendJson } from '@/components/admin/AdminDataProvider';
import { AdminEmptyState } from '@/components/admin/AdminEmptyState';
import { AdminField, adminInputClass } from '@/components/admin/AdminFormFields';
import { AdminGhostButton, AdminPrimaryButton } from '@/components/admin/AdminButtons';
import { DashboardModal } from '@/components/admin/DashboardModal';
import { ADMIN_BASE } from '@/components/admin/shell/nav';
import { useAdminToast } from '@/components/admin/ToastContext';
import { PageHeader } from '@/components/admin/ui/PageHeader';
import { StatusChip } from '@/components/admin/ui/StatusChip';
import { formatTermDates, peso, type TermSummaryDto } from './termTypes';

/** Officer terms, newest first. Each opens a full term report. */
export function TermsSection() {
  const router = useRouter();
  const { toast } = useAdminToast();
  const [terms, setTerms] = useState<TermSummaryDto[] | null>(null);
  const [suggestedOpening, setSuggestedOpening] = useState(0);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'open' | 'closed'>('all');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/terms', { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not load terms.');
      setTerms(data.terms);
      setSuggestedOpening(Number(data.suggestedOpening ?? 0));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load terms.');
      setTerms([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openTerm = terms?.find((t) => t.status === 'open');

  const shown = useMemo(() => {
    const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return (terms ?? []).filter((t) => {
      if (status !== 'all' && t.status !== status) return false;
      if (!words.length) return true;
      const haystack = [t.title, t.start_date.slice(0, 4), t.end_date.slice(0, 4), t.masterCouncilor ?? '', ...t.officerNames]
        .join(' ')
        .toLowerCase();
      return words.every((w) => haystack.includes(w));
    });
  }, [terms, search, status]);

  return (
    <>
      <PageHeader
        kicker="Members"
        title="Term reports"
        lead="One report per officers' term: who served, who stood out, money in and out, and the fund turned over to the next term."
        meta={
          terms ? (
            <StatusChip>{shown.length === terms.length ? `${terms.length} terms` : `${shown.length} of ${terms.length} terms`}</StatusChip>
          ) : null
        }
        actions={
          <button type="button" className="cs-btn cs-btn-primary" onClick={() => setCreating(true)}>
            <Plus /> New term
          </button>
        }
      />

      {error ? <p className="cs-tile mb-4 p-4 text-sm text-red-300">{error}</p> : null}

      {terms === null ? (
        <p className="text-sm text-[var(--cs-dim)]">Loading terms…</p>
      ) : terms.length === 0 ? (
        <AdminEmptyState
          title="No terms yet"
          description="Start the current term. The officer roster is copied in, and the money totals come from the Funds ledger."
        />
      ) : (
        <>
          <div className="mb-[14px] flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative flex-1">
              <span className="sr-only">Search terms</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cs-dim)]" aria-hidden />
              <input
                type="search"
                className={`${adminInputClass()} !pl-9`}
                placeholder="Search by term, year, Master Councilor or officer name"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <div className="flex gap-1.5" role="group" aria-label="Filter by status">
              {(['all', 'open', 'closed'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={status === value}
                  onClick={() => setStatus(value)}
                  className={`cs-btn ${status === value ? 'cs-btn-primary' : ''}`}
                >
                  {value === 'all' ? 'All' : value === 'open' ? 'Current' : 'Closed'}
                </button>
              ))}
            </div>
          </div>
          {shown.length === 0 ? (
            <div className="cs-tile flex flex-col items-start gap-3 p-6 text-sm text-[var(--cs-dim)]">
              No terms match your search.
              <button
                type="button"
                className="cs-btn"
                onClick={() => {
                  setSearch('');
                  setStatus('all');
                }}
              >
                <X /> Clear search
              </button>
            </div>
          ) : (
            <ul className="grid gap-[14px] md:grid-cols-2 xl:grid-cols-3">
              {shown.map((t) => {
                const turnover = t.status === 'closed' ? (t.turnover_amount ?? t.finances.ending) : t.finances.ending;
                return (
                  <li key={t.id}>
                    <Link
                      href={`${ADMIN_BASE}/terms/${t.id}`}
                      className="cs-tile block p-5 transition hover:shadow-[inset_0_0_0_1px_var(--cs-edge)]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-lg font-semibold">{t.title}</p>
                          <p className="mt-1 text-xs text-[var(--cs-dim)]">{formatTermDates(t.start_date, t.end_date)}</p>
                          <p className="mt-2 flex items-center gap-1.5 text-sm">
                            <Crown className="h-3.5 w-3.5 shrink-0 text-gold" aria-hidden />
                            <span className="text-[var(--cs-dim)]">Master Councilor:</span>
                            <span className="truncate font-semibold">{t.masterCouncilor || 'Not set'}</span>
                          </p>
                        </div>
                        <StatusChip tone={t.status === 'open' ? 'green' : 'muted'}>{t.status === 'open' ? 'Current' : 'Closed'}</StatusChip>
                      </div>
                      <dl className="mt-5 grid grid-cols-3 gap-3 text-sm">
                        <div>
                          <dt className="cs-label">Income</dt>
                          <dd className="mt-1 font-semibold tabular-nums">{peso(t.finances.income)}</dd>
                        </div>
                        <div>
                          <dt className="cs-label">Expenses</dt>
                          <dd className="mt-1 font-semibold tabular-nums">{peso(t.finances.expenses)}</dd>
                        </div>
                        <div>
                          <dt className="cs-label">{t.status === 'closed' ? 'Turned over' : 'Balance now'}</dt>
                          <dd className="mt-1 font-semibold tabular-nums text-gold">{peso(turnover)}</dd>
                        </div>
                      </dl>
                      <p className="mt-4 flex items-center gap-1.5 text-xs text-[var(--cs-dim)]">
                        <Star className="h-3.5 w-3.5 text-gold" aria-hidden />
                        {t.outstandingCount} outstanding of {t.officerCount} officers
                      </p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {creating ? (
        <NewTermModal
          suggestedOpening={suggestedOpening}
          hasOpenTerm={Boolean(openTerm)}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            toast('success', 'Term created.');
            router.push(`${ADMIN_BASE}/terms/${id}`);
          }}
        />
      ) : null}
    </>
  );
}

function NewTermModal({
  suggestedOpening,
  hasOpenTerm,
  onClose,
  onCreated,
}: {
  suggestedOpening: number;
  hasOpenTerm: boolean;
  onClose: () => void;
  onCreated: (id: number) => void;
}) {
  const { toast } = useAdminToast();
  const year = new Date().getFullYear();
  const [form, setForm] = useState({
    title: `Term ${year}`,
    start_date: `${year}-01-01`,
    end_date: `${year}-12-31`,
    opening_balance: String(suggestedOpening || 0),
    copy_officers: true,
  });
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({
      ...f,
      [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value,
    }));

  const submit = async () => {
    setSaving(true);
    try {
      const data = await sendJson('/api/admin/terms', 'POST', form, 'Could not create the term.');
      onCreated(Number(data.id));
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not create the term.');
      setSaving(false);
    }
  };

  return (
    <DashboardModal
      open
      onClose={saving ? () => {} : onClose}
      title="New term"
      description="Money totals are calculated from the Funds ledger between these dates."
      footer={
        <>
          <AdminGhostButton disabled={saving} onClick={onClose}>
            Cancel
          </AdminGhostButton>
          <AdminPrimaryButton loading={saving} onClick={() => void submit()}>
            Create term
          </AdminPrimaryButton>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {hasOpenTerm ? (
          <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-200 sm:col-span-2">
            Another term is still open. Close it first so its turnover carries into this one.
          </p>
        ) : null}
        <AdminField label="Term name" htmlFor="term-title" required className="sm:col-span-2">
          <input id="term-title" className={adminInputClass()} value={form.title} onChange={set('title')} />
        </AdminField>
        <AdminField label="Start date" htmlFor="term-start" required>
          <input id="term-start" type="date" className={adminInputClass()} value={form.start_date} onChange={set('start_date')} />
        </AdminField>
        <AdminField label="End date" htmlFor="term-end" required>
          <input id="term-end" type="date" className={adminInputClass()} value={form.end_date} onChange={set('end_date')} />
        </AdminField>
        <AdminField label="Fund received from previous term (₱)" htmlFor="term-opening" className="sm:col-span-2">
          <input
            id="term-opening"
            type="number"
            min="0"
            step="0.01"
            className={adminInputClass()}
            value={form.opening_balance}
            onChange={set('opening_balance')}
          />
        </AdminField>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={form.copy_officers} onChange={set('copy_officers')} />
          Copy the current officers into this term
        </label>
      </div>
    </DashboardModal>
  );
}
