'use client';

import { useState } from 'react';
import { AdminGhostButton, AdminPrimaryButton } from '@/components/admin/AdminButtons';
import { useAdminData } from '@/components/admin/AdminDataProvider';
import { AdminField, adminInputClass } from '@/components/admin/AdminFormFields';
import { DashboardModal } from '@/components/admin/DashboardModal';
import { useAdminToast } from '@/components/admin/ToastContext';

type Kind = 'Approved' | 'Initiated';

/** Add a petitioner or Sir Knight by hand, without the public petition form or consent email. */
export function AddMemberModal({ initialKind, onClose }: { initialKind: Kind; onClose: () => void }) {
  const { addMember } = useAdminData();
  const { toast } = useAdminToast();
  const [form, setForm] = useState({
    status: initialKind as Kind,
    name: '',
    email: '',
    phone: '',
    age: '',
    school: '',
    address: '',
    degreeYear: String(new Date().getFullYear()),
  });
  const [saving, setSaving] = useState(false);
  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm((p) => ({ ...p, [key]: e.target.value })),
  });
  const isKnight = form.status === 'Initiated';

  const submit = async () => {
    if (!form.name.trim()) {
      toast('error', 'Name is required.');
      return;
    }
    setSaving(true);
    try {
      await addMember({ ...form, degreeYear: isKnight ? form.degreeYear : '' });
      toast('success', `${form.name.trim()} added as ${isKnight ? 'a Sir Knight' : 'a petitioner'}.`);
      onClose();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not add the member.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardModal
      open
      onClose={() => !saving && onClose()}
      title="Add member"
      description="Add a petitioner or Sir Knight directly. No email is sent."
      footer={
        <>
          <AdminGhostButton disabled={saving} onClick={onClose}>
            Cancel
          </AdminGhostButton>
          <AdminPrimaryButton loading={saving} onClick={() => void submit()}>
            Add {isKnight ? 'Sir Knight' : 'petitioner'}
          </AdminPrimaryButton>
        </>
      }
    >
      <form
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="flex gap-2 sm:col-span-2" role="radiogroup" aria-label="Member type">
          {(['Approved', 'Initiated'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={form.status === k}
              className={`cs-btn cs-btn-sm ${form.status === k ? 'cs-btn-primary' : 'cs-btn-ghost'}`}
              onClick={() => setForm((p) => ({ ...p, status: k }))}
            >
              {k === 'Approved' ? 'Petitioner' : 'Sir Knight'}
            </button>
          ))}
        </div>
        <AdminField label="Full name" htmlFor="am-name" required className="sm:col-span-2">
          <input id="am-name" autoFocus className={adminInputClass()} {...field('name')} />
        </AdminField>
        <AdminField label="Email" htmlFor="am-email">
          <input id="am-email" type="email" className={adminInputClass()} {...field('email')} />
        </AdminField>
        <AdminField label="Phone" htmlFor="am-phone">
          <input id="am-phone" type="tel" className={adminInputClass()} {...field('phone')} />
        </AdminField>
        <AdminField label="Age" htmlFor="am-age">
          <input id="am-age" type="number" min={1} max={120} inputMode="numeric" className={adminInputClass()} {...field('age')} />
        </AdminField>
        <AdminField label="School" htmlFor="am-school">
          <input id="am-school" className={adminInputClass()} {...field('school')} />
        </AdminField>
        <AdminField label="Address" htmlFor="am-address" className="sm:col-span-2">
          <input id="am-address" className={adminInputClass()} {...field('address')} />
        </AdminField>
        {isKnight ? (
          <AdminField label="DeMolay Degree Year" htmlFor="am-year">
            <input
              id="am-year"
              type="number"
              inputMode="numeric"
              min={1919}
              max={new Date().getFullYear() + 1}
              className={adminInputClass()}
              {...field('degreeYear')}
            />
          </AdminField>
        ) : null}
        <button type="submit" hidden />
      </form>
    </DashboardModal>
  );
}
