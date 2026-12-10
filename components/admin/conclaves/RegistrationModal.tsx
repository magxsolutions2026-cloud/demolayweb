'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ChapterInput } from '@/components/ChapterInput';
import { ConclaveRoleField } from '@/components/ConclaveRoleField';
import { AdminGhostButton, AdminPrimaryButton } from '@/components/admin/AdminButtons';
import { sendJson } from '@/components/admin/AdminDataProvider';
import { AdminField, adminInputClass } from '@/components/admin/AdminFormFields';
import { DashboardModal } from '@/components/admin/DashboardModal';
import { useAdminToast } from '@/components/admin/ToastContext';
import { peso } from '@/components/admin/funds/orderExports';
import { KIND_LABEL, type ConclaveItem, type DelegateRole, type RegistrationItem, type RegistrationKind } from './types';

type Row = { key: number; full_name: string; role: DelegateRole; role_other: string; fee: string };
let seq = 0;
const row = (fee: number, p?: Partial<Row>): Row => ({ key: (seq += 1), full_name: '', role: 'delegate', role_other: '', fee: String(fee), ...p });

/** Add a walk-in (or any) registration at the desk, or edit one: chapter, contact and the delegate list. */
export function RegistrationModal({
  conclave,
  registration,
  onClose,
  onSaved,
}: {
  conclave: ConclaveItem;
  registration: RegistrationItem | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useAdminToast();
  const feeOf = (k: RegistrationKind) => (k === 'early_bird' ? conclave.early_bird_fee : conclave.walk_in_fee);
  const [kind, setKind] = useState<RegistrationKind>(registration?.kind ?? 'walk_in');
  const [info, setInfo] = useState({
    chapter_name: registration?.chapter_name ?? '',
    contact_name: registration?.contact_name ?? '',
    email: registration?.email ?? '',
    phone: registration?.phone ?? '',
    admin_note: registration?.admin_note ?? '',
  });
  const [rows, setRows] = useState<Row[]>(() =>
    registration?.delegates.length
      ? registration.delegates.map((d) => row(d.fee, { full_name: d.full_name, role: d.role, role_other: d.role_other ?? '' }))
      : [row(feeOf(kind))],
  );
  const [paidNow, setPaidNow] = useState(false);
  const [saving, setSaving] = useState(false);

  const patchRow = (key: number, p: Partial<Row>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const total = rows.filter((r) => r.full_name.trim()).reduce((s, r) => s + (Number(r.fee) || 0), 0);

  const changeKind = (next: RegistrationKind) => {
    // Rows still on the old default fee move to the new one; hand-set fees stay.
    const from = feeOf(kind);
    setRows((list) => list.map((r) => (Number(r.fee) === from ? { ...r, fee: String(feeOf(next)) } : r)));
    setKind(next);
  };

  const submit = async () => {
    setSaving(true);
    try {
      const payload = { ...info, kind, delegates: rows.map(({ full_name, role, role_other, fee }) => ({ full_name, role, role_other, fee })) };
      if (registration) {
        await sendJson(`/api/admin/conclaves/registrations/${registration.id}`, 'PATCH', { action: 'edit', ...payload }, 'Could not save.');
        toast('success', 'Registration saved.');
      } else {
        const res = await sendJson(`/api/admin/conclaves/${conclave.id}/registrations`, 'POST', { ...payload, paid: paidNow }, 'Could not register.');
        toast('success', `Registered ${info.chapter_name} · ${res.referenceCode}`);
      }
      onSaved();
      onClose();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardModal
      open
      onClose={() => !saving && onClose()}
      title={registration ? `Edit ${registration.reference_code}` : 'Add chapter registration'}
      description={registration ? undefined : 'For walk-ins at the venue or chapters that registered by message.'}
      size="lg"
      footer={
        <>
          <span className="mr-auto text-sm text-white/60">
            Total <b className="tabular-nums text-white">{peso(total)}</b>
          </span>
          <AdminGhostButton disabled={saving} onClick={onClose}>
            Cancel
          </AdminGhostButton>
          <AdminPrimaryButton loading={saving} onClick={() => void submit()}>
            {registration ? 'Save' : paidNow ? 'Register as paid' : 'Register'}
          </AdminPrimaryButton>
        </>
      }
    >
      <div className="mb-4 flex gap-2">
        {(['walk_in', 'early_bird'] as RegistrationKind[]).map((k) => (
          <button key={k} type="button" className={`cs-btn ${kind === k ? 'cs-btn-primary' : 'cs-btn-ghost'}`} onClick={() => changeKind(k)}>
            {KIND_LABEL[k]} · {peso(feeOf(k))}
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField label="Chapter" htmlFor="rg-chapter" required>
          <ChapterInput className={adminInputClass()} required value={info.chapter_name} onChange={(chapter_name) => setInfo((i) => ({ ...i, chapter_name }))} />
        </AdminField>
        <AdminField label="Contact person" htmlFor="rg-contact" required>
          <input id="rg-contact" className={adminInputClass()} value={info.contact_name} onChange={(e) => setInfo((i) => ({ ...i, contact_name: e.target.value }))} />
        </AdminField>
        <AdminField label="Email" htmlFor="rg-email">
          <input id="rg-email" type="email" className={adminInputClass()} value={info.email} onChange={(e) => setInfo((i) => ({ ...i, email: e.target.value }))} />
        </AdminField>
        <AdminField label="Mobile" htmlFor="rg-phone">
          <input id="rg-phone" className={adminInputClass()} value={info.phone} onChange={(e) => setInfo((i) => ({ ...i, phone: e.target.value }))} />
        </AdminField>
      </div>

      <p className="mb-2 mt-6 text-xs font-medium uppercase tracking-wider text-white/70">Delegates ({rows.filter((r) => r.full_name.trim()).length})</p>
      <div className="grid gap-2">
        {rows.map((r, i) => (
          <div key={r.key} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_130px_110px_auto]">
            <input
              aria-label={`Delegate ${i + 1} name`}
              className={adminInputClass()}
              placeholder={`Delegate ${i + 1} full name`}
              value={r.full_name}
              onChange={(e) => patchRow(r.key, { full_name: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setRows((list) => [...list, row(feeOf(kind))]);
                }
              }}
            />
            <span className="max-sm:hidden">
              <ConclaveRoleField
                className={adminInputClass()}
                role={r.role}
                other={r.role_other}
                onChange={(role, role_other) => patchRow(r.key, { role, role_other })}
              />
            </span>
            <input aria-label="Fee" type="number" min="0" step="0.01" className={`${adminInputClass()} max-sm:hidden`} value={r.fee} onChange={(e) => patchRow(r.key, { fee: e.target.value })} />
            <button
              type="button"
              className="cs-icon-btn !h-10 !w-10 hover:!text-[var(--cs-red)]"
              aria-label="Remove delegate"
              disabled={rows.length === 1}
              onClick={() => setRows((list) => list.filter((x) => x.key !== r.key))}
            >
              <Trash2 />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-gold/30 py-2.5 text-sm text-gold/80 transition hover:border-gold/60 hover:bg-gold/[0.05]"
          onClick={() => setRows((list) => [...list, row(feeOf(kind))])}
        >
          <Plus className="h-4 w-4" /> Add delegate
        </button>
      </div>

      <AdminField label="Admin note" htmlFor="rg-note" className="mt-4">
        <input id="rg-note" className={adminInputClass()} value={info.admin_note} onChange={(e) => setInfo((i) => ({ ...i, admin_note: e.target.value }))} />
      </AdminField>
      {registration ? null : (
        <label className="mt-4 flex items-center gap-3 text-sm">
          <input type="checkbox" checked={paidNow} onChange={(e) => setPaidNow(e.target.checked)} />
          Paid now (cash at the desk). Adds the income to the Funds ledger.
        </label>
      )}
    </DashboardModal>
  );
}
