'use client';

import { useState } from 'react';
import { AdminGhostButton, AdminPrimaryButton } from '@/components/admin/AdminButtons';
import { sendJson } from '@/components/admin/AdminDataProvider';
import { AdminField, adminInputClass } from '@/components/admin/AdminFormFields';
import { DashboardModal } from '@/components/admin/DashboardModal';
import { useAdminToast } from '@/components/admin/ToastContext';
import { PaymentMethodsEditor } from '@/components/admin/sections/DriveFormModal';
import { PhotoPicker } from '@/components/admin/ui/PhotoPicker';
import { LEVEL_LABEL, type ConclaveItem, type ConclaveLevel } from './types';

const LEVELS = Object.keys(LEVEL_LABEL) as ConclaveLevel[];

function initial(c: ConclaveItem | null) {
  const year = new Date().getFullYear();
  return {
    level: c?.level ?? ('region_ii' as ConclaveLevel),
    name: c?.name ?? `${LEVEL_LABEL.region_ii} ${year}`,
    slug: c?.slug ?? '',
    venue: c?.venue ?? '',
    start_date: c?.start_date.slice(0, 10) ?? '',
    end_date: c?.end_date.slice(0, 10) ?? '',
    early_bird_fee: c ? String(c.early_bird_fee) : '',
    early_bird_until: c?.early_bird_until?.slice(0, 10) ?? '',
    walk_in_fee: c ? String(c.walk_in_fee) : '',
    // New conclaves take sign-ups right away; that is what puts the Register button on the site.
    registration_open: c?.registration_open ?? true,
    payment_methods: c?.payment_methods ?? [],
    notes: c?.notes ?? '',
    show_on_events: c ? !!c.event_id : true,
    image_urls: c?.image_urls ?? [],
  };
}

/** Create or edit a conclave the chapter hosts: dates, early bird and walk-in fees, payment QR codes. */
export function ConclaveFormModal({ conclave, onClose, onSaved }: { conclave: ConclaveItem | null; onClose: () => void; onSaved: (id: number) => void }) {
  const { toast } = useAdminToast();
  const [form, setForm] = useState(() => initial(conclave));
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(0);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const submit = async () => {
    if (busy > 0) return;
    setSaving(true);
    try {
      const payload = { ...form, payment_methods: form.payment_methods.filter((m) => m.qr_url || m.account_number) };
      const res = conclave
        ? await sendJson(`/api/admin/conclaves/${conclave.id}`, 'PUT', payload, 'Could not save the conclave.')
        : await sendJson('/api/admin/conclaves', 'POST', payload, 'Could not create the conclave.');
      toast('success', 'Conclave saved.');
      onSaved(conclave?.id ?? Number(res.id));
      onClose();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not save the conclave.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardModal
      open
      onClose={() => !saving && onClose()}
      title={conclave ? 'Edit conclave' : 'Host a conclave'}
      description="Visiting chapters register here. Early bird pays the lower fee until the deadline; walk-ins pay the regular fee."
      size="lg"
      footer={
        <>
          <AdminGhostButton disabled={saving} onClick={onClose}>
            Cancel
          </AdminGhostButton>
          <AdminPrimaryButton loading={saving} disabled={busy > 0} onClick={() => void submit()}>
            Save conclave
          </AdminPrimaryButton>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField label="Level" htmlFor="cv-level" required>
          <select
            id="cv-level"
            className={adminInputClass()}
            value={form.level}
            onChange={(e) => {
              const level = e.target.value as ConclaveLevel;
              // Keep the name in step with the level until the admin types their own.
              const auto = LEVELS.some((l) => form.name.startsWith(LEVEL_LABEL[l]));
              set({ level, ...(auto || !form.name ? { name: `${LEVEL_LABEL[level]} ${new Date().getFullYear()}` } : {}) });
            }}
          >
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
        </AdminField>
        <AdminField label="Name" htmlFor="cv-name" required>
          <input id="cv-name" className={adminInputClass()} value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </AdminField>
        <AdminField label="Venue" htmlFor="cv-venue">
          <input id="cv-venue" className={adminInputClass()} value={form.venue} placeholder="City of Ilagan, Isabela" onChange={(e) => set({ venue: e.target.value })} />
        </AdminField>
        <AdminField label="Public link" htmlFor="cv-slug">
          <input id="cv-slug" className={adminInputClass()} value={form.slug} placeholder="Made from the name" onChange={(e) => set({ slug: e.target.value })} />
        </AdminField>
        <AdminField label="Starts" htmlFor="cv-start" required>
          <input id="cv-start" type="date" className={adminInputClass()} value={form.start_date} onChange={(e) => set({ start_date: e.target.value })} />
        </AdminField>
        <AdminField label="Ends" htmlFor="cv-end" required>
          <input id="cv-end" type="date" className={adminInputClass()} value={form.end_date} onChange={(e) => set({ end_date: e.target.value })} />
        </AdminField>
        <AdminField label="Early bird fee per delegate (₱)" htmlFor="cv-eb">
          <input id="cv-eb" type="number" min="0" step="0.01" className={adminInputClass()} value={form.early_bird_fee} onChange={(e) => set({ early_bird_fee: e.target.value })} />
        </AdminField>
        <AdminField label="Early bird until" htmlFor="cv-ebu">
          <input id="cv-ebu" type="date" className={adminInputClass()} value={form.early_bird_until} onChange={(e) => set({ early_bird_until: e.target.value })} />
        </AdminField>
        <AdminField label="Walk-in / regular fee per delegate (₱)" htmlFor="cv-wi">
          <input id="cv-wi" type="number" min="0" step="0.01" className={adminInputClass()} value={form.walk_in_fee} onChange={(e) => set({ walk_in_fee: e.target.value })} />
        </AdminField>
        <label className="flex items-center gap-3 self-end rounded-xl bg-black/25 px-4 py-3 text-sm shadow-[inset_0_0_0_1px_var(--cs-line)]">
          <input type="checkbox" checked={form.registration_open} onChange={(e) => set({ registration_open: e.target.checked })} />
          Open the public sign-up page
        </label>
        <label className="flex items-center gap-3 rounded-xl bg-black/25 px-4 py-3 text-sm shadow-[inset_0_0_0_1px_var(--cs-line)] sm:col-span-2">
          <input type="checkbox" checked={form.show_on_events} onChange={(e) => set({ show_on_events: e.target.checked })} />
          <span>
            Post on the public Events calendar
            <span className="block text-xs text-white/50">Creates an Important event and keeps it updated. While sign-up is open it shows a “Register your chapter” button.</span>
          </span>
        </label>
        <AdminField label="Notes for chapters" htmlFor="cv-notes" className="sm:col-span-2">
          <textarea id="cv-notes" rows={3} className={adminInputClass()} value={form.notes} placeholder="What to bring, schedule, dress code…" onChange={(e) => set({ notes: e.target.value })} />
        </AdminField>
      </div>
      <div className="mt-6">
        <PhotoPicker
          max={6}
          framing
          label="Poster & photos (the first one is the cover)"
          value={form.image_urls}
          onChange={(next) => setForm((f) => ({ ...f, image_urls: typeof next === 'function' ? next(f.image_urls) : next }))}
          onBusyChange={(b) => setBusy((n) => Math.max(0, n + (b ? 1 : -1)))}
        />
      </div>
      <p className="mb-2 mt-6 text-xs font-medium uppercase tracking-wider text-white/70">Payment QR codes</p>
      <PaymentMethodsEditor
        value={form.payment_methods}
        onChange={(payment_methods) => set({ payment_methods })}
        onBusyChange={(b) => setBusy((n) => Math.max(0, n + (b ? 1 : -1)))}
      />
    </DashboardModal>
  );
}
