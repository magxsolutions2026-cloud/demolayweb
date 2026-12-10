'use client';

import { ArrowLeft, Ban, CheckCircle2, Download, ExternalLink, Pencil, Plus, Printer, Receipt, RotateCcw, Trash2, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { sendJson, useAdminData } from '@/components/admin/AdminDataProvider';
import { AdminIconButton } from '@/components/admin/AdminIconButton';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { useAdminToast } from '@/components/admin/ToastContext';
import { csvCell, download, peso } from '@/components/admin/funds/orderExports';
import { ADMIN_BASE } from '@/components/admin/shell/nav';
import { DataList, type DataColumn } from '@/components/admin/ui/DataList';
import { DetailsDrawer } from '@/components/admin/ui/DetailsDrawer';
import { PageHeader } from '@/components/admin/ui/PageHeader';
import { StatusChip } from '@/components/admin/ui/StatusChip';
import { useQueryState } from '@/components/admin/ui/useQueryState';
import { ConclaveFormModal } from './ConclaveFormModal';
import { RegistrationModal } from './RegistrationModal';
import {
  fmtDay,
  KIND_LABEL,
  LEVEL_LABEL,
  roleText,
  STATUS_LABEL,
  type ConclaveItem,
  type RegistrationItem,
  type RegistrationStatus,
} from './types';

const TABS = ['all', 'pending', 'paid', 'early_bird', 'walk_in', 'cancelled'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, string> = { all: 'All', pending: 'Unpaid', paid: 'Paid', early_bird: 'Early bird', walk_in: 'Walk-in', cancelled: 'Cancelled' };
const STATUS_TONE = { pending: 'amber', paid: 'green', cancelled: 'muted' } as const;

function matches(r: RegistrationItem, tab: Tab) {
  if (tab === 'all') return r.status !== 'cancelled';
  if (tab === 'early_bird' || tab === 'walk_in') return r.kind === tab && r.status !== 'cancelled';
  return r.status === tab;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Printable delegate list per chapter, with a signature column for the registration desk. */
function printList(conclave: ConclaveItem, regs: RegistrationItem[]) {
  const w = window.open('', '_blank');
  if (!w) return;
  const body = regs
    .map(
      (r) => `<h3>${esc(r.chapter_name)} <small>${esc(r.reference_code)} · ${KIND_LABEL[r.kind]} · ${STATUS_LABEL[r.status]} · ${peso(r.total_amount)}</small></h3>
      <table><tr><th>#</th><th>Name</th><th>Role</th><th>Signature</th></tr>
      ${r.delegates.map((d, i) => `<tr><td>${i + 1}</td><td>${esc(d.full_name)}</td><td>${esc(roleText(d))}</td><td></td></tr>`).join('')}</table>`,
    )
    .join('');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(conclave.name)} delegates</title>
  <style>body{font-family:Arial,sans-serif;margin:24px;color:#111}h1{color:#730e1b;margin:0}h3{margin:22px 0 6px}small{color:#666;font-weight:normal}
  table{width:100%;border-collapse:collapse}th,td{border:1px solid #ccc;padding:6px 8px;text-align:left;font-size:13px}th{background:#f4efe0}td:last-child{width:35%}</style>
  </head><body><h1>${esc(conclave.name)}</h1><p>${esc(conclave.venue ?? '')} · ${fmtDay(conclave.start_date)} · ${regs.length} chapters ·
  ${regs.reduce((n, r) => n + r.delegates.length, 0)} delegates</p>${body}</body></html>`);
  w.document.close();
  w.focus();
  w.print();
}

function exportCsv(conclave: ConclaveItem, regs: RegistrationItem[]) {
  const header = ['Reference', 'Chapter', 'Type', 'Status', 'Delegate', 'Role', 'Fee', 'Checked in', 'Contact', 'Email', 'Phone', 'Payment ref', 'Paid'];
  const lines = regs.flatMap((r) =>
    r.delegates.map((d) =>
      [r.reference_code, r.chapter_name, KIND_LABEL[r.kind], STATUS_LABEL[r.status], d.full_name, roleText(d), d.fee.toFixed(2), d.checked_in_at ? 'Yes' : '', r.contact_name, r.email, r.phone, r.payment_ref, r.paid_at?.slice(0, 10)]
        .map(csvCell)
        .join(','),
    ),
  );
  download(new Blob(['﻿' + [header.join(','), ...lines].join('\n')], { type: 'text/csv' }), `${conclave.slug}-delegates.csv`);
}

export function ConclaveDetail({ id }: { id: number }) {
  const { fundsRefreshSignal, canDelete } = useAdminData();
  const { toast } = useAdminToast();
  const { params, set } = useQueryState();
  const [conclave, setConclave] = useState<ConclaveItem | null>(null);
  const [regs, setRegs] = useState<RegistrationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingConclave, setEditingConclave] = useState(false);
  const [regModal, setRegModal] = useState<RegistrationItem | 'new' | null>(null);
  const [pendingDelete, setPendingDelete] = useState<RegistrationItem | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/conclaves/${id}`, { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not load the conclave.');
      setConclave(data.conclave);
      setRegs(data.registrations || []);
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not load the conclave.');
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    void load();
  }, [load, fundsRefreshSignal]);

  const rawTab = params.get('tab') as Tab | null;
  const tab: Tab = rawTab && TABS.includes(rawTab) ? rawTab : 'all';
  const rows = useMemo(() => regs.filter((r) => matches(r, tab)), [regs, tab]);
  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t, regs.filter((r) => matches(r, t)).length])) as Record<Tab, number>, [regs]);
  const active = regs.filter((r) => r.status !== 'cancelled');
  const stats = {
    delegates: active.reduce((n, r) => n + r.delegates.length, 0),
    checkedIn: active.reduce((n, r) => n + r.delegates.filter((d) => d.checked_in_at).length, 0),
    collected: active.filter((r) => r.status === 'paid').reduce((s, r) => s + r.total_amount, 0),
    unpaid: active.filter((r) => r.status === 'pending').reduce((s, r) => s + r.total_amount, 0),
  };

  const viewId = Number(params.get('reg')) || null;
  const viewing = viewId ? regs.find((r) => r.id === viewId) ?? null : null;

  const setStatus = async (r: RegistrationItem, status: RegistrationStatus) => {
    setBusy(true);
    try {
      const res = await sendJson(`/api/admin/conclaves/registrations/${r.id}`, 'PATCH', { action: 'status', status }, 'Could not update.');
      toast(
        'success',
        status === 'paid'
          ? `${r.chapter_name} marked paid and added to the Funds ledger${res.emailed ? '; receipt emailed' : ''}.`
          : `${r.chapter_name} marked ${STATUS_LABEL[status].toLowerCase()}.`,
      );
      await load();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not update.');
    } finally {
      setBusy(false);
    }
  };

  const toggleCheckIn = async (r: RegistrationItem, delegateId: number, checked: boolean) => {
    setRegs((list) =>
      list.map((x) => (x.id === r.id ? { ...x, delegates: x.delegates.map((d) => (d.id === delegateId ? { ...d, checked_in_at: checked ? new Date().toISOString() : null } : d)) } : x)),
    );
    try {
      await sendJson(`/api/admin/conclaves/registrations/${r.id}`, 'PATCH', { action: 'checkin', delegate_id: delegateId, checked_in: checked }, 'Could not check in.');
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not check in.');
      void load();
    }
  };

  const runDelete = async () => {
    if (!pendingDelete) return;
    setBusy(true);
    try {
      await sendJson(`/api/admin/conclaves/registrations/${pendingDelete.id}`, 'DELETE', {}, 'Could not delete.');
      toast('success', `Deleted ${pendingDelete.reference_code}.`);
      setPendingDelete(null);
      set({ reg: null });
      await load();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not delete.');
    } finally {
      setBusy(false);
    }
  };

  if (!conclave) {
    return <p className="p-8 text-center text-white/60">{loading ? 'Loading conclave…' : 'Conclave not found.'}</p>;
  }

  const columns: DataColumn<RegistrationItem>[] = [
    {
      key: 'chapter',
      header: 'Chapter',
      sortValue: (r) => r.chapter_name.toLowerCase(),
      render: (r) => (
        <span className="block min-w-0 max-w-[280px]">
          <span className="block truncate font-medium">{r.chapter_name}</span>
          <span className="block truncate text-xs text-white/45">
            {r.reference_code} · {r.contact_name}
          </span>
        </span>
      ),
    },
    { key: 'kind', header: 'Type', sortValue: (r) => r.kind, render: (r) => <StatusChip tone={r.kind === 'early_bird' ? 'gold' : 'maroon'}>{KIND_LABEL[r.kind]}</StatusChip> },
    { key: 'delegates', header: 'Delegates', sortValue: (r) => r.delegates.length, render: (r) => <span className="tabular-nums">{r.delegates.length}</span> },
    { key: 'total', header: 'Amount', sortValue: (r) => r.total_amount, render: (r) => <span className="font-semibold tabular-nums">{peso(r.total_amount)}</span> },
    {
      key: 'status',
      header: 'Payment',
      sortValue: (r) => r.status,
      render: (r) => (
        <span className="flex items-center gap-2">
          <StatusChip tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</StatusChip>
          {r.status === 'pending' && r.payment_submitted_at ? <span className="text-xs text-amber-300">proof sent</span> : null}
        </span>
      ),
    },
  ];

  const kpis = [
    { label: 'Chapters', value: String(active.length), note: `${counts.early_bird} early bird · ${counts.walk_in} walk-in` },
    { label: 'Delegates', value: String(stats.delegates), note: `${stats.checkedIn} checked in` },
    { label: 'Collected', value: peso(stats.collected), note: 'In the Funds ledger' },
    { label: 'Unpaid', value: peso(stats.unpaid), note: `${counts.pending} chapters` },
  ];

  return (
    <>
      <Link href={`${ADMIN_BASE}/conclaves`} className="mb-3 inline-flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-white/55 hover:text-gold">
        <ArrowLeft className="h-4 w-4" /> All conclaves
      </Link>
      <PageHeader
        kicker="Conclave"
        title={conclave.name}
        lead={`${LEVEL_LABEL[conclave.level]} · ${conclave.venue ? `${conclave.venue} · ` : ''}${fmtDay(conclave.start_date)}. Early bird ${peso(conclave.early_bird_fee)}${conclave.early_bird_until ? ` until ${fmtDay(conclave.early_bird_until)}` : ''}, walk-in ${peso(conclave.walk_in_fee)} per delegate.`}
        meta={<StatusChip tone={conclave.registration_open ? 'green' : 'muted'}>{conclave.registration_open ? 'Sign-up open' : 'Sign-up closed'}</StatusChip>}
        actions={
          <>
            {conclave.registration_open ? (
              <a href={`/conclave/${conclave.slug}`} target="_blank" rel="noreferrer" className="cs-btn cs-btn-ghost">
                <ExternalLink /> Sign-up page
              </a>
            ) : null}
            <button type="button" className="cs-btn cs-btn-ghost" onClick={() => setEditingConclave(true)}>
              <Pencil /> Edit
            </button>
            <button type="button" className="cs-btn cs-btn-primary" onClick={() => setRegModal('new')}>
              <Plus /> Add walk-in
            </button>
          </>
        }
      />

      {!conclave.registration_open ? (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-500/10 px-4 py-3 text-sm text-amber-100 shadow-[inset_0_0_0_1px_rgba(251,191,36,0.35)]">
          <span className="flex-1">
            Sign-up is closed, so the website shows no Register button. Turn on “Open the public sign-up page” to let chapters register online.
          </span>
          <button type="button" className="cs-btn cs-btn-primary" onClick={() => setEditingConclave(true)}>
            Open sign-up
          </button>
        </div>
      ) : null}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="cs-tile p-4">
            <p className="cs-label">{k.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{k.value}</p>
            <p className="text-xs text-[var(--cs-dim)]">{k.note}</p>
          </div>
        ))}
      </div>

      <DataList
        rows={rows}
        columns={columns}
        getRowId={(r) => r.id}
        searchText={(r) => `${r.chapter_name} ${r.reference_code} ${r.contact_name} ${r.delegates.map((d) => d.full_name).join(' ')}`}
        searchPlaceholder="Search chapter, reference or delegate…"
        tabs={TABS.map((t) => ({ value: t, label: TAB_LABEL[t], count: counts[t] }))}
        activeTab={tab}
        onTabChange={(value) => set({ tab: value === 'all' ? null : value })}
        onRowClick={(r) => set({ reg: String(r.id) })}
        activeRowId={viewId}
        toolbarExtra={
          <>
            <button type="button" className="cs-btn cs-btn-ghost" onClick={() => exportCsv(conclave, rows)} disabled={!rows.length}>
              <Download /> CSV
            </button>
            <button type="button" className="cs-btn cs-btn-ghost" onClick={() => printList(conclave, rows)} disabled={!rows.length}>
              <Printer /> Print
            </button>
          </>
        }
        rowActions={(r) => (
          <>
            {r.status === 'pending' ? (
              <AdminIconButton label="Mark paid" onClick={() => void setStatus(r, 'paid')}>
                <CheckCircle2 />
              </AdminIconButton>
            ) : null}
            <AdminIconButton label="Edit registration" onClick={() => setRegModal(r)}>
              <Pencil />
            </AdminIconButton>
          </>
        )}
        emptyTitle={loading ? 'Loading registrations…' : 'No registrations here'}
        emptyDescription={loading ? undefined : 'Chapters that sign up on the public page appear here. Add walk-ins with the button above.'}
      />

      <DetailsDrawer
        open={!!viewing}
        onClose={() => set({ reg: null })}
        title={viewing?.chapter_name ?? ''}
        subtitle={viewing ? `${viewing.reference_code} · ${KIND_LABEL[viewing.kind]} · registered ${fmtDay(viewing.created_at)}` : ''}
        chip={viewing ? <StatusChip tone={STATUS_TONE[viewing.status]}>{STATUS_LABEL[viewing.status]}</StatusChip> : null}
        footer={
          viewing ? (
            <div className="flex flex-wrap gap-2">
              {viewing.status === 'pending' ? (
                <button type="button" className="cs-btn cs-btn-primary" disabled={busy} onClick={() => void setStatus(viewing, 'paid')}>
                  <CheckCircle2 /> Mark paid · {peso(viewing.total_amount)}
                </button>
              ) : null}
              {viewing.status === 'paid' ? (
                <button type="button" className="cs-btn cs-btn-ghost" disabled={busy} onClick={() => void setStatus(viewing, 'pending')}>
                  <RotateCcw /> Undo paid
                </button>
              ) : null}
              {viewing.status !== 'cancelled' ? (
                <button type="button" className="cs-btn cs-btn-ghost" disabled={busy} onClick={() => void setStatus(viewing, 'cancelled')}>
                  <Ban /> Cancel
                </button>
              ) : (
                <button type="button" className="cs-btn cs-btn-ghost" disabled={busy} onClick={() => void setStatus(viewing, 'pending')}>
                  <RotateCcw /> Restore
                </button>
              )}
              <button type="button" className="cs-btn cs-btn-ghost" onClick={() => setRegModal(viewing)}>
                <Pencil /> Edit
              </button>
              {canDelete ? (
                <button type="button" className="cs-btn cs-btn-ghost hover:!text-[var(--cs-red)]" onClick={() => setPendingDelete(viewing)}>
                  <Trash2 /> Delete
                </button>
              ) : null}
            </div>
          ) : null
        }
      >
        {viewing ? (
          <div className="grid gap-5 text-sm">
            <div className="grid gap-1 text-white/75">
              <p>
                <span className="text-white/45">Contact:</span> {viewing.contact_name}
              </p>
              {viewing.email ? <p>{viewing.email}</p> : null}
              {viewing.phone ? <p>{viewing.phone}</p> : null}
              {viewing.admin_note ? <p className="text-white/55">Note: {viewing.admin_note}</p> : null}
            </div>
            {viewing.payment_ref || viewing.payment_proof_url ? (
              <div className="rounded-xl bg-black/25 p-3 shadow-[inset_0_0_0_1px_var(--cs-line)]">
                <p className="cs-label">Proof of payment</p>
                {viewing.payment_ref ? <p className="mt-1">Ref no. {viewing.payment_ref}</p> : null}
                {viewing.payment_proof_url ? (
                  <a href={viewing.payment_proof_url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-gold hover:underline">
                    <Receipt className="h-4 w-4" /> View receipt
                  </a>
                ) : null}
              </div>
            ) : null}
            <div>
              <p className="cs-label mb-2">
                Delegates · {viewing.delegates.length} · {peso(viewing.total_amount)}
              </p>
              <ul className="grid gap-1.5">
                {viewing.delegates.map((d) => (
                  <li key={d.id} className="flex items-center gap-3 rounded-xl bg-black/20 px-3 py-2">
                    <label className="flex flex-1 cursor-pointer items-center gap-3">
                      <input type="checkbox" checked={!!d.checked_in_at} onChange={(e) => void toggleCheckIn(viewing, d.id, e.target.checked)} aria-label={`Check in ${d.full_name}`} />
                      <span className="flex-1">
                        {d.full_name}
                        <span className="block text-xs text-white/45">
                          {roleText(d)}
                          {d.email ? ` · ${d.email}` : ''}
                        </span>
                      </span>
                    </label>
                    {d.checked_in_at ? <UserCheck className="h-4 w-4 text-emerald-300" aria-label="Checked in" /> : null}
                    <span className="tabular-nums text-white/60">{peso(d.fee)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-white/45">Tick a delegate when they arrive at the registration desk.</p>
            </div>
          </div>
        ) : null}
      </DetailsDrawer>

      {editingConclave ? <ConclaveFormModal conclave={conclave} onClose={() => setEditingConclave(false)} onSaved={() => void load()} /> : null}
      {regModal ? (
        <RegistrationModal
          key={regModal === 'new' ? 'new' : regModal.id}
          conclave={conclave}
          registration={regModal === 'new' ? null : regModal}
          onClose={() => setRegModal(null)}
          onSaved={() => void load()}
        />
      ) : null}
      <ConfirmModal
        open={!!pendingDelete}
        onClose={() => !busy && setPendingDelete(null)}
        title="Delete this registration?"
        message={pendingDelete ? `${pendingDelete.chapter_name} (${pendingDelete.reference_code}) and its delegates will be removed. Any income it added to the Funds ledger is removed too.` : ''}
        confirmLabel="Delete"
        danger
        loading={busy}
        onConfirm={runDelete}
      />
    </>
  );
}
