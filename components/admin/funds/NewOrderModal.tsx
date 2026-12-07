'use client';

import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { ChapterInput } from '@/components/ChapterInput';
import { AdminGhostButton, AdminPrimaryButton } from '@/components/admin/AdminButtons';
import { DashboardModal } from '@/components/admin/DashboardModal';
import { useAdminToast } from '@/components/admin/ToastContext';
import type { CampaignProductItem } from '@/components/admin/types';
import { peso } from './orderExports';

export type NewOrderDrive = { id: number; name: string; products: CampaignProductItem[] };

type Line = { key: string; productId: number; option: string; quantity: number };

const emptyBuyer = { name: '', chapter: '', email: '', phone: '', notes: '', admin_note: '' };

/** Admin records an order by hand: walk-in, chat or phone buyers. */
export function NewOrderModal({
  open,
  drive,
  onClose,
  onSaved,
}: {
  open: boolean;
  drive: NewOrderDrive | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useAdminToast();
  const products = (drive?.products ?? []).filter((p) => p.is_active);
  const [buyer, setBuyer] = useState(emptyBuyer);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [paid, setPaid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // One row per product, or per product option (size) when the product has options.
  const lines: Line[] = products.flatMap((p) =>
    p.option_label && p.options.length
      ? p.options.map((o) => ({ key: `${p.id}::${o}`, productId: p.id, option: o, quantity: qty[`${p.id}::${o}`] ?? 0 }))
      : [{ key: `${p.id}::`, productId: p.id, option: '', quantity: qty[`${p.id}::`] ?? 0 }],
  );
  const priceOf = (id: number) => products.find((p) => p.id === id)?.price ?? 0;
  const total = lines.reduce((sum, l) => sum + l.quantity * priceOf(l.productId), 0);
  const count = lines.reduce((n, l) => n + l.quantity, 0);

  const bump = (key: string, by: number) => setQty((q) => ({ ...q, [key]: Math.max(0, Math.min(500, (q[key] ?? 0) + by)) }));
  const field = (k: keyof typeof emptyBuyer) => ({
    value: buyer[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setBuyer((b) => ({ ...b, [k]: e.target.value })),
  });

  const close = () => {
    if (busy) return;
    setBuyer(emptyBuyer);
    setQty({});
    setPaid(false);
    setError('');
    onClose();
  };

  const save = async () => {
    if (!drive) return;
    if (!buyer.name.trim()) return setError("Enter the buyer's name.");
    if (!count) return setError('Add at least one item.');
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/admin/funds/orders', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          campaign_id: drive.id,
          ...buyer,
          status: paid ? 'paid' : 'pending',
          items: lines.filter((l) => l.quantity > 0).map((l) => ({ productId: l.productId, option: l.option || null, quantity: l.quantity })),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not save the order.');
      toast('success', `Order ${json.referenceCode} added.`);
      setBusy(false);
      onSaved();
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the order.');
      setBusy(false);
    }
  };

  const input = 'input w-full rounded-xl px-3 py-2 text-sm';
  const label = 'grid gap-1 text-xs uppercase tracking-wider text-white/60';

  return (
    <DashboardModal
      open={open}
      onClose={close}
      title="New order"
      description={drive ? `Record an order for ${drive.name}, e.g. a walk-in or chat buyer.` : ''}
      footer={
        <>
          <AdminGhostButton type="button" disabled={busy} onClick={close}>
            Cancel
          </AdminGhostButton>
          <AdminPrimaryButton type="button" loading={busy} onClick={() => void save()}>
            Save order · {peso(total)}
          </AdminPrimaryButton>
        </>
      }
    >
      <div className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>
            Buyer name *
            <input className={input} autoFocus maxLength={255} {...field('name')} />
          </label>
          <label className={label}>
            Chapter
            <ChapterInput className={input} value={buyer.chapter} onChange={(chapter) => setBuyer((b) => ({ ...b, chapter }))} />
          </label>
          <label className={label}>
            Email (for status emails)
            <input className={input} type="email" maxLength={255} {...field('email')} />
          </label>
          <label className={label}>
            Phone
            <input className={input} maxLength={64} {...field('phone')} />
          </label>
        </div>

        <div className="grid gap-2">
          <p className="text-xs uppercase tracking-wider text-white/60">Items</p>
          {lines.length === 0 ? (
            <p className="text-sm text-white/60">This fundraiser has no active products.</p>
          ) : (
            lines.map((l) => {
              const p = products.find((x) => x.id === l.productId)!;
              return (
                <div key={l.key} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 px-3 py-2">
                  <div className="min-w-0 text-sm">
                    <div className="truncate text-white" title={p.name}>{p.name}</div>
                    {l.option ? (
                      <div className="text-xs font-semibold text-[#d4af37]">
                        {p.option_label}: {l.option}
                      </div>
                    ) : null}
                    <div className="text-xs text-white/50">
                      {peso(p.price)}
                      {p.remaining != null ? ` · ${p.remaining} left` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" className="cs-btn cs-btn-ghost cs-btn-sm" aria-label="Less" onClick={() => bump(l.key, -1)} disabled={!l.quantity}>
                      <Minus />
                    </button>
                    <input
                      className="input w-14 rounded-lg px-2 py-1 text-center text-sm"
                      inputMode="numeric"
                      value={l.quantity}
                      onChange={(e) => setQty((q) => ({ ...q, [l.key]: Math.max(0, Math.min(500, Number(e.target.value.replace(/\D/g, '')) || 0)) }))}
                    />
                    <button type="button" className="cs-btn cs-btn-ghost cs-btn-sm" aria-label="More" onClick={() => bump(l.key, 1)}>
                      <Plus />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <label className={label}>
          Buyer notes
          <textarea rows={2} className={input} maxLength={1000} {...field('notes')} />
        </label>
        <label className={label}>
          Admin note (only admins see this)
          <textarea rows={2} className={input} maxLength={1000} {...field('admin_note')} />
        </label>

        <label className="flex items-center gap-2 text-sm text-white/80">
          <input type="checkbox" className="accent-[#d4af37]" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
          Already paid
        </label>

        {error ? <p className="text-sm text-red-400">{error}</p> : null}
      </div>
    </DashboardModal>
  );
}
