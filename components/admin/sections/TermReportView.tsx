'use client';

import { ArrowLeft, Lock, Plus, Printer, Star, Trash2, Unlock } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { sendJson, useAdminData } from '@/components/admin/AdminDataProvider';
import { AdminField, adminInputClass } from '@/components/admin/AdminFormFields';
import { AdminGhostButton, AdminPrimaryButton } from '@/components/admin/AdminButtons';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { DashboardModal } from '@/components/admin/DashboardModal';
import { ADMIN_BASE } from '@/components/admin/shell/nav';
import { useAdminToast } from '@/components/admin/ToastContext';
import { PageHeader } from '@/components/admin/ui/PageHeader';
import { StatusChip } from '@/components/admin/ui/StatusChip';
import { TermReportPrintPreview } from '@/components/admin/print/TermReportPrintPreview';
import { formatTermDates, peso, type TermOfficerDto, type TermReportDto } from './termTypes';

type Draft = {
  title: string;
  start_date: string;
  end_date: string;
  opening_balance: string;
  highlights: string;
  officers: TermOfficerDto[];
};

const toDraft = (r: TermReportDto): Draft => ({
  title: r.title,
  start_date: r.start_date.slice(0, 10),
  end_date: r.end_date.slice(0, 10),
  opening_balance: String(r.opening_balance),
  highlights: r.highlights ?? '',
  officers: r.officers.map((o) => ({ ...o, citation: o.citation ?? '' })),
});

/** Full report for one officers' term: money, roster with outstanding officers, highlights, turnover. */
export function TermReportView({ id }: { id: number }) {
  const router = useRouter();
  const { toast } = useAdminToast();
  const { canDelete } = useAdminData();
  const [report, setReport] = useState<TermReportDto | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [printing, setPrinting] = useState(false);

  const apply = (r: TermReportDto) => {
    setReport(r);
    setDraft(toDraft(r));
  };

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/terms/${id}`, { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not load the term.');
      apply(data.report);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the term.');
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <p className="cs-tile p-5 text-sm text-red-300">{error}</p>;
  if (!report || !draft) return <p className="text-sm text-[var(--cs-dim)]">Loading report…</p>;

  const closed = report.status === 'closed';
  const f = report.finances;
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(report));

  const patch = async (body: Record<string, unknown>, success: string) => {
    setSaving(true);
    try {
      const data = await sendJson(`/api/admin/terms/${id}`, 'PATCH', body, 'Could not save the term.');
      apply(data.report);
      toast('success', success);
      return true;
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not save the term.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const save = () => patch({ ...draft }, 'Term report saved.');

  const setOfficer = (index: number, changes: Partial<TermOfficerDto>) =>
    setDraft((d) => d && { ...d, officers: d.officers.map((o, i) => (i === index ? { ...o, ...changes } : o)) });

  const outstanding = draft.officers.filter((o) => o.is_outstanding).length;

  return (
    <>
      <Link href={`${ADMIN_BASE}/terms`} className="mb-4 inline-flex items-center gap-1.5 text-sm text-[var(--cs-dim)] hover:text-gold">
        <ArrowLeft className="h-4 w-4" /> All terms
      </Link>

      <PageHeader
        kicker="Term report"
        title={report.title}
        lead={formatTermDates(report.start_date, report.end_date)}
        meta={
          <>
            <StatusChip tone={closed ? 'muted' : 'green'}>{closed ? 'Closed' : 'Current term'}</StatusChip>
            <StatusChip>{outstanding} outstanding</StatusChip>
          </>
        }
        actions={
          <>
            <button type="button" className="cs-btn" onClick={() => setPrinting(true)}>
              <Printer /> Print preview
            </button>
            {closed ? (
              <button type="button" className="cs-btn" disabled={saving} onClick={() => void patch({ action: 'reopen' }, 'Term reopened.')}>
                <Unlock /> Reopen
              </button>
            ) : (
              <button type="button" className="cs-btn cs-btn-primary" disabled={saving || dirty} onClick={() => setClosing(true)}>
                <Lock /> Close term
              </button>
            )}
          </>
        }
      />

      {/* Money */}
      <section className="grid grid-cols-2 gap-[14px] md:grid-cols-3 xl:grid-cols-5">
        <Stat label="From previous term" value={peso(f.opening)} />
        <Stat label="Income" value={peso(f.income)} note={f.orders ? `incl. ${peso(f.orders)} orders` : undefined} />
        <Stat label="Expenses" value={peso(f.expenses)} />
        <Stat label="Ending balance" value={peso(f.ending)} note="Opening + income − expenses" />
        <Stat
          label={closed ? 'Turned over' : 'To turn over'}
          value={peso(closed ? report.turnover_amount ?? f.ending : f.ending)}
          note={closed && report.turnover_amount !== null && report.turnover_amount !== f.ending ? `Differs by ${peso(report.turnover_amount - f.ending)}` : closed ? 'Passed to the next term' : 'Set when the term closes'}
          highlight
        />
      </section>

      <section className="mt-[14px] grid gap-[14px] lg:grid-cols-2">
        <Breakdown title="Income by source" rows={f.incomeBySource} empty="No income recorded in this term yet." />
        <Breakdown title="Expenses by category" rows={f.expensesByCategory} empty="No expenses recorded in this term yet." />
      </section>
      {closed && report.turnover_note ? (
        <p className="cs-tile mt-[14px] p-4 text-sm text-[var(--cs-dim)]">
          <span className="font-semibold text-gold">Turnover note:</span> {report.turnover_note}
        </p>
      ) : null}

      {/* Roster */}
      <section className="cs-tile mt-[14px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Officers this term</h2>
            <p className="text-xs text-[var(--cs-dim)]">Star the outstanding officers and say why. Closed terms show them on the public officers page.</p>
          </div>
          <button
            type="button"
            className="cs-btn"
            onClick={() =>
              setDraft((d) => d && { ...d, officers: [...d.officers, { name: '', position: '', photo_url: null, is_outstanding: false, citation: '' }] })
            }
          >
            <Plus /> Add officer
          </button>
        </div>

        {draft.officers.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--cs-dim)]">No officers in this term yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-white/5">
            {draft.officers.map((o, index) => (
              <li key={o.id ?? `new-${index}`} className="grid gap-3 py-3 md:grid-cols-[auto_1fr_1fr_2fr_auto] md:items-start">
                <button
                  type="button"
                  aria-pressed={o.is_outstanding}
                  title={o.is_outstanding ? 'Outstanding officer' : 'Mark as outstanding'}
                  onClick={() => setOfficer(index, { is_outstanding: !o.is_outstanding })}
                  className={`grid h-10 w-10 place-items-center rounded-lg border transition ${
                    o.is_outstanding ? 'border-gold/60 bg-gold/15 text-gold' : 'border-white/10 text-white/30 hover:text-gold/70'
                  }`}
                >
                  <Star className={`h-5 w-5 ${o.is_outstanding ? 'fill-current' : ''}`} />
                  <span className="sr-only">Outstanding</span>
                </button>
                <input
                  aria-label="Name"
                  placeholder="Name"
                  className={adminInputClass()}
                  value={o.name}
                  onChange={(e) => setOfficer(index, { name: e.target.value })}
                />
                <input
                  aria-label="Position"
                  placeholder="Position"
                  className={adminInputClass()}
                  value={o.position}
                  onChange={(e) => setOfficer(index, { position: e.target.value })}
                />
                <input
                  aria-label="Why outstanding"
                  placeholder={o.is_outstanding ? 'Why outstanding (e.g. led 3 service projects)' : 'Mark the star to add a citation'}
                  disabled={!o.is_outstanding}
                  className={adminInputClass()}
                  value={o.citation ?? ''}
                  onChange={(e) => setOfficer(index, { citation: e.target.value })}
                />
                <button
                  type="button"
                  aria-label="Remove officer"
                  className="grid h-10 w-10 place-items-center rounded-lg text-white/40 hover:bg-red-500/10 hover:text-red-300"
                  onClick={() => setDraft((d) => d && { ...d, officers: d.officers.filter((_, i) => i !== index) })}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Details */}
      <section className="cs-tile mt-[14px] grid gap-4 p-5 md:grid-cols-2">
        <AdminField label="Highlights and accomplishments" htmlFor="term-highlights" className="md:col-span-2">
          <textarea
            id="term-highlights"
            rows={5}
            className={adminInputClass()}
            placeholder="Projects, ceremonies, awards and other milestones of this term."
            value={draft.highlights}
            onChange={(e) => setDraft({ ...draft, highlights: e.target.value })}
          />
        </AdminField>
        <AdminField label="Term name" htmlFor="term-name">
          <input id="term-name" className={adminInputClass()} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
        </AdminField>
        <AdminField label="Fund received from previous term (₱)" htmlFor="term-open">
          <input
            id="term-open"
            type="number"
            min="0"
            step="0.01"
            className={adminInputClass()}
            value={draft.opening_balance}
            onChange={(e) => setDraft({ ...draft, opening_balance: e.target.value })}
          />
        </AdminField>
        <AdminField label="Start date" htmlFor="term-s">
          <input id="term-s" type="date" className={adminInputClass()} value={draft.start_date} onChange={(e) => setDraft({ ...draft, start_date: e.target.value })} />
        </AdminField>
        <AdminField label="End date" htmlFor="term-e">
          <input id="term-e" type="date" className={adminInputClass()} value={draft.end_date} onChange={(e) => setDraft({ ...draft, end_date: e.target.value })} />
        </AdminField>
      </section>

      <div className="sticky bottom-4 mt-[14px] flex flex-wrap items-center justify-between gap-3">
        {canDelete ? (
          <button type="button" className="cs-btn text-red-300" onClick={() => setDeleting(true)}>
            <Trash2 /> Delete term
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          {dirty ? (
            <AdminGhostButton disabled={saving} onClick={() => setDraft(toDraft(report))}>
              Discard changes
            </AdminGhostButton>
          ) : null}
          <AdminPrimaryButton loading={saving} disabled={!dirty} onClick={() => void save()}>
            Save report
          </AdminPrimaryButton>
        </div>
      </div>

      {closing ? (
        <CloseTermModal
          ending={f.ending}
          saving={saving}
          onClose={() => setClosing(false)}
          onConfirm={async (amount, note) => {
            if (await patch({ action: 'close', turnover_amount: amount, turnover_note: note }, 'Term closed. Turnover recorded.')) setClosing(false);
          }}
        />
      ) : null}

      <ConfirmModal
        open={deleting}
        onClose={() => setDeleting(false)}
        title="Delete this term?"
        message={`"${report.title}" and its officer roster will be deleted. The Funds ledger is not affected.`}
        confirmLabel="Delete term"
        danger
        loading={saving}
        onConfirm={async () => {
          setSaving(true);
          try {
            const res = await fetch(`/api/admin/terms/${id}`, { method: 'DELETE', credentials: 'include' });
            if (!res.ok) throw new Error('Could not delete the term.');
            router.push(`${ADMIN_BASE}/terms`);
          } catch (e) {
            toast('error', e instanceof Error ? e.message : 'Could not delete the term.');
            setSaving(false);
          }
        }}
      />
      {printing ? <TermReportPrintPreview report={report} unsaved={dirty} onClose={() => setPrinting(false)} /> : null}
    </>
  );
}

function Stat({ label, value, note, highlight }: { label: string; value: string; note?: string; highlight?: boolean }) {
  return (
    <div className={`cs-tile flex flex-col gap-1.5 p-4 ${highlight ? 'shadow-[inset_0_0_0_1px_rgba(212,175,55,0.45)]' : ''}`}>
      <span className="cs-label">{label}</span>
      <span className={`text-xl font-semibold tabular-nums ${highlight ? 'text-gold' : ''}`}>{value}</span>
      {note ? <span className="text-xs text-[var(--cs-dim)]">{note}</span> : null}
    </div>
  );
}

function Breakdown({ title, rows, empty }: { title: string; rows: { label: string; total: number }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <div className="cs-tile p-5">
      <h2 className="text-base font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--cs-dim)]">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {rows.map((r) => (
            <li key={r.label}>
              <div className="flex justify-between gap-3 text-sm">
                <span className="capitalize">{r.label}</span>
                <span className="tabular-nums">{peso(r.total)}</span>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-white/5">
                <div className="h-full rounded-full bg-gold/70" style={{ width: `${(r.total / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CloseTermModal({
  ending,
  saving,
  onClose,
  onConfirm,
}: {
  ending: number;
  saving: boolean;
  onClose: () => void;
  onConfirm: (amount: number, note: string) => void | Promise<void>;
}) {
  const [amount, setAmount] = useState(String(ending));
  const [note, setNote] = useState('');
  const value = Number(amount);
  const diff = Number.isFinite(value) ? value - ending : 0;

  return (
    <DashboardModal
      open
      onClose={saving ? () => {} : onClose}
      title="Close this term"
      description="Record the fund turned over to the next term. The next new term starts with this amount."
      footer={
        <>
          <AdminGhostButton disabled={saving} onClick={onClose}>
            Cancel
          </AdminGhostButton>
          <AdminPrimaryButton loading={saving} disabled={!Number.isFinite(value) || value < 0} onClick={() => void onConfirm(value, note)}>
            Close term
          </AdminPrimaryButton>
        </>
      }
    >
      <div className="grid gap-4">
        <p className="text-sm text-[var(--cs-dim)]">
          Ending balance from the ledger: <span className="font-semibold text-gold">{peso(ending)}</span>
        </p>
        <AdminField label="Amount turned over (₱)" htmlFor="turnover-amount" required>
          <input
            id="turnover-amount"
            type="number"
            min="0"
            step="0.01"
            className={adminInputClass()}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </AdminField>
        {Math.abs(diff) >= 0.01 ? (
          <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            This is {peso(Math.abs(diff))} {diff > 0 ? 'more' : 'less'} than the ledger balance. Explain why below.
          </p>
        ) : null}
        <AdminField label="Note (optional)" htmlFor="turnover-note">
          <textarea
            id="turnover-note"
            rows={3}
            className={adminInputClass()}
            placeholder="e.g. Cash counted and received by the incoming Treasurer."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </AdminField>
      </div>
    </DashboardModal>
  );
}
