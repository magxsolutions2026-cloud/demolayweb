'use client';

import { Gift, HandHeart, Plus, QrCode, ShoppingBag, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { AdminGhostButton, AdminPrimaryButton } from '@/components/admin/AdminButtons';
import { sendJson } from '@/components/admin/AdminDataProvider';
import { AdminField, adminInputClass } from '@/components/admin/AdminFormFields';
import { DashboardModal } from '@/components/admin/DashboardModal';
import { useAdminToast } from '@/components/admin/ToastContext';
import type { CampaignItem, PaymentMethodItem } from '@/components/admin/types';
import { PhotoPicker } from '@/components/admin/ui/PhotoPicker';

type ProductDraft = {
  key: string;
  id: number | null;
  name: string;
  description: string;
  price: string;
  image_urls: string[];
  hasChoice: boolean;
  option_label: string;
  options: string[];
  stock_limit: string;
  is_active: boolean;
  sold: number;
};

const CHOICE_PRESETS: Record<string, string[]> = {
  Size: ['XS', 'S', 'M', 'L', 'XL', '2XL'],
  Color: ['Black', 'White', 'Maroon'],
  Flavor: [],
  Design: [],
};

let keySeq = 0;
const newKey = () => `p${Date.now()}-${(keySeq += 1)}`;

const emptyProduct = (): ProductDraft => ({
  key: newKey(),
  id: null,
  name: '',
  description: '',
  price: '',
  image_urls: [],
  hasChoice: false,
  option_label: 'Size',
  options: [],
  stock_limit: '',
  is_active: true,
  sold: 0,
});

function todayYmd() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
}

function fromCampaign(c: CampaignItem | null) {
  if (!c) {
    const start = todayYmd();
    const end = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
    return {
      name: '',
      slug: '',
      campaign_type: 'sale' as 'sale' | 'general',
      status: 'draft' as CampaignItem['status'],
      goal_amount: '',
      start_date: start,
      end_date: end,
      summary: '',
      description: '',
      image_urls: [] as string[],
      payment_methods: [] as PaymentMethodItem[],
      product: emptyProduct(),
    };
  }
  return {
    name: c.name,
    slug: c.slug ?? '',
    campaign_type: c.campaign_type,
    status: c.status,
    goal_amount: String(c.goal_amount || ''),
    start_date: c.start_date.slice(0, 10),
    end_date: c.end_date.slice(0, 10),
    summary: c.summary ?? '',
    description: c.description ?? '',
    image_urls: c.image_urls ?? [],
    payment_methods: c.payment_methods ?? [],
    product: ((p) => (p ? {
      key: newKey(),
      id: p.id,
      name: p.name,
      description: p.description ?? '',
      price: String(p.price),
      image_urls: p.image_urls,
      hasChoice: !!p.option_label,
      option_label: p.option_label ?? 'Size',
      options: p.options,
      stock_limit: p.stock_limit == null ? '' : String(p.stock_limit),
      is_active: true,
      sold: p.sold,
    } : emptyProduct()))(c.products.find((x) => x.is_active) ?? c.products[0]),
  };
}

/** Chip input: type and press Enter or comma to add. */
function ChipInput({ value, onChange, placeholder }: { value: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [text, setText] = useState('');
  const add = (raw: string) => {
    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const next = [...value];
    for (const p of parts) if (!next.some((v) => v.toLowerCase() === p.toLowerCase())) next.push(p.slice(0, 40));
    onChange(next);
    setText('');
  };
  return (
    <div className="input flex min-h-[44px] w-full flex-wrap items-center gap-1.5 rounded-xl px-2 py-1.5">
      {value.map((v) => (
        <span key={v} className="cs-chip !h-7 !normal-case !tracking-normal text-[12px]">
          {v}
          <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter((x) => x !== v))}>
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <input
        className="min-w-[120px] flex-1 bg-transparent px-1 text-sm outline-none"
        value={text}
        placeholder={value.length ? 'Add another…' : placeholder}
        onChange={(e) => {
          const v = e.target.value;
          if (v.includes(',')) add(v);
          else setText(v);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (text.trim()) add(text);
          } else if (e.key === 'Backspace' && !text && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => text.trim() && add(text)}
      />
    </div>
  );
}

function ProductCard({
  product,
  onChange,
  onBusyChange,
}: {
  product: ProductDraft;
  onChange: (patch: Partial<ProductDraft>) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const id = product.key;
  return (
    <div className="rounded-2xl bg-black/25 p-4 shadow-[inset_0_0_0_1px_var(--cs-line)]">
      {product.sold > 0 ? (
        <p className="mb-3 text-xs text-white/50">
          <span className="cs-chip mr-2">{product.sold} sold</span>
          Price and options changes apply to new orders only.
        </p>
      ) : null}
      <div className="grid gap-3 md:grid-cols-[1fr_1.4fr]">
        <PhotoPicker
          max={4}
          framing
          label="Product photos"
          value={product.image_urls}
          onChange={(next) => onChange({ image_urls: typeof next === 'function' ? next(product.image_urls) : next })}
          onBusyChange={onBusyChange}
        />
        <div className="grid gap-3">
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <AdminField label="Item name" htmlFor={`${id}-name`} required>
              <input
                id={`${id}-name`}
                className={adminInputClass()}
                value={product.name}
                placeholder="e.g. Chapter shirt, Lanyard, Cookies"
                onChange={(e) => onChange({ name: e.target.value })}
              />
            </AdminField>
            <AdminField label="Price ₱" htmlFor={`${id}-price`} required>
              <input
                id={`${id}-price`}
                inputMode="decimal"
                className={adminInputClass()}
                value={product.price}
                placeholder="350"
                onChange={(e) => onChange({ price: e.target.value.replace(/[^0-9.]/g, '') })}
              />
            </AdminField>
          </div>
          <AdminField label="Short description" htmlFor={`${id}-desc`}>
            <input
              id={`${id}-desc`}
              className={adminInputClass()}
              value={product.description}
              placeholder="Material, what's included, pickup notes…"
              onChange={(e) => onChange({ description: e.target.value })}
            />
          </AdminField>

          <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
            <div>
              <label className="mb-1.5 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-white/80">
                <input
                  type="checkbox"
                  className="accent-[#d4af37]"
                  checked={product.hasChoice}
                  onChange={(e) =>
                    onChange({
                      hasChoice: e.target.checked,
                      options:
                        e.target.checked && !product.options.length
                          ? CHOICE_PRESETS[product.option_label] ?? []
                          : product.options,
                    })
                  }
                />
                Buyer picks an option
              </label>
              {product.hasChoice ? (
                <div className="grid gap-3 rounded-xl p-3 shadow-[inset_0_0_0_1px_var(--cs-line)]">
                  <div>
                    <label htmlFor={`${id}-optname`} className="mb-1 block text-xs text-white/60">
                      1. What do they pick?
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        id={`${id}-optname`}
                        className={`${adminInputClass()} max-w-[10rem]`}
                        value={product.option_label}
                        onChange={(e) => onChange({ option_label: e.target.value })}
                        placeholder="e.g. Size"
                      />
                      {Object.keys(CHOICE_PRESETS).map((label) => (
                        <button
                          key={label}
                          type="button"
                          className={`rounded-full px-3 py-1 text-xs shadow-[inset_0_0_0_1px_var(--cs-line)] ${
                            product.option_label === label ? 'bg-gold/20 text-gold' : 'text-white/60 hover:text-white'
                          }`}
                          onClick={() => {
                            // Swap in the preset's choices unless the admin already typed their own.
                            const untouched =
                              !product.options.length ||
                              Object.values(CHOICE_PRESETS).some(
                                (p) => p.length === product.options.length && p.every((v, i) => v === product.options[i]),
                              );
                            onChange({
                              option_label: label,
                              options: untouched ? CHOICE_PRESETS[label] : product.options,
                            });
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1 text-xs text-white/60">
                      2. {product.option_label.trim() || 'Choice'} choices buyers can pick
                    </p>
                    <ChipInput
                      value={product.options}
                      onChange={(options) => onChange({ options })}
                      placeholder={`Type a ${product.option_label.trim().toLowerCase() || 'choice'} and press Enter`}
                    />
                    {!product.options.length ? (
                      <p className="mt-1 text-xs text-amber-300/80">Add at least one choice.</p>
                    ) : null}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-white/40">No sizes or variants. Turn on for shirts, flavors, colors…</p>
              )}
            </div>
            <AdminField label="Stock limit" htmlFor={`${id}-stock`}>
              <input
                id={`${id}-stock`}
                inputMode="numeric"
                className={adminInputClass()}
                value={product.stock_limit}
                placeholder="Unlimited"
                onChange={(e) => onChange({ stock_limit: e.target.value.replace(/[^0-9]/g, '') })}
              />
            </AdminField>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Payment QR codes buyers see after placing an order (GCash, Maya, bank…). */
function PaymentMethodsEditor({
  value,
  onChange,
  onBusyChange,
}: {
  value: PaymentMethodItem[];
  onChange: (next: PaymentMethodItem[]) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const patch = (i: number, p: Partial<PaymentMethodItem>) => onChange(value.map((m, j) => (j === i ? { ...m, ...p } : m)));
  return (
    <div className="grid gap-3">
      {value.map((m, i) => (
        <div key={i} className="grid gap-3 rounded-2xl bg-black/25 p-4 shadow-[inset_0_0_0_1px_var(--cs-line)] sm:grid-cols-[140px_1fr]">
          <PhotoPicker
            label="QR image"
            max={1}
            value={m.qr_url ? [m.qr_url] : []}
            onChange={(next) => {
              const list = typeof next === 'function' ? next(m.qr_url ? [m.qr_url] : []) : next;
              patch(i, { qr_url: list[0] ?? null });
            }}
            onBusyChange={onBusyChange}
          />
          <div className="grid content-start gap-3">
            <div className="flex items-end gap-2">
              <AdminField label="Label" htmlFor={`pm-label-${i}`} className="flex-1">
                <input
                  id={`pm-label-${i}`}
                  className={adminInputClass()}
                  value={m.label}
                  placeholder="GCash, Maya, BPI…"
                  onChange={(e) => patch(i, { label: e.target.value })}
                />
              </AdminField>
              <button
                type="button"
                className="cs-icon-btn mb-1 !h-9 !w-9 hover:!text-[var(--cs-red)]"
                title="Remove"
                aria-label="Remove payment method"
                onClick={() => onChange(value.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </button>
            </div>
            <AdminField label="Account name" htmlFor={`pm-name-${i}`}>
              <input
                id={`pm-name-${i}`}
                className={adminInputClass()}
                value={m.account_name ?? ''}
                placeholder="Juan D."
                onChange={(e) => patch(i, { account_name: e.target.value })}
              />
            </AdminField>
            <AdminField label="Number" htmlFor={`pm-no-${i}`}>
              <input
                id={`pm-no-${i}`}
                className={adminInputClass()}
                value={m.account_number ?? ''}
                placeholder="09xx xxx xxxx"
                onChange={(e) => patch(i, { account_number: e.target.value })}
              />
            </AdminField>
          </div>
        </div>
      ))}
      {value.length < 6 ? (
        <button
          type="button"
          className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-gold/30 py-3 text-sm text-gold/80 transition hover:border-gold/60 hover:bg-gold/[0.05]"
          onClick={() => onChange([...value, { label: value.length ? '' : 'GCash', account_name: '', account_number: '', qr_url: null }])}
        >
          <Plus className="h-4 w-4" /> Add payment QR
        </button>
      ) : null}
    </div>
  );
}

/** Create or edit a fundraising drive and the products it sells. */
export function DriveFormModal({
  campaign,
  onClose,
  onSaved,
}: {
  campaign: CampaignItem | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useAdminToast();
  const [form, setForm] = useState(() => fromCampaign(campaign));
  const [saving, setSaving] = useState(false);
  const [busyUploads, setBusyUploads] = useState(0);
  const uploading = busyUploads > 0;
  const isSale = form.campaign_type === 'sale';

  const setBusy = (busy: boolean) => setBusyUploads((n) => Math.max(0, n + (busy ? 1 : -1)));
  const patchProduct = (patch: Partial<ProductDraft>) => setForm((f) => ({ ...f, product: { ...f.product, ...patch } }));

  const submit = async (statusOverride?: CampaignItem['status']) => {
    if (uploading) return;
    const status = statusOverride ?? form.status;
    const payload = {
      // A product sale has one item, so the item name is the fundraiser name.
      name: isSale ? form.product.name : form.name,
      slug: form.slug,
      campaign_type: form.campaign_type,
      status,
      goal_amount: form.goal_amount,
      start_date: form.start_date,
      end_date: form.end_date,
      summary: form.summary,
      description: form.description,
      image_urls: form.image_urls,
      payment_methods: isSale ? form.payment_methods.filter((m) => m.qr_url || m.account_number) : [],
      products: isSale
        ? [
            {
              id: form.product.id,
              name: form.product.name,
              description: form.product.description,
              price: form.product.price,
              image_urls: form.product.image_urls,
              option_label: form.product.hasChoice ? form.product.option_label : null,
              options: form.product.hasChoice ? form.product.options : [],
              stock_limit: form.product.stock_limit,
              is_active: true,
            },
          ]
        : [],
    };
    setSaving(true);
    try {
      if (campaign) await sendJson(`/api/admin/funds/campaigns/${campaign.id}`, 'PUT', payload, 'Could not save the fundraiser.');
      else await sendJson('/api/admin/funds/campaigns', 'POST', payload, 'Could not create the fundraiser.');
      toast('success', status === 'active' ? 'Fundraiser saved and open for orders.' : 'Fundraiser saved.');
      onSaved();
      onClose();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not save the fundraiser.');
    } finally {
      setSaving(false);
    }
  };

  const canPublish = !campaign || campaign.status === 'draft';
  const autoGoal = (() => {
    const price = Number(form.product.price) || 0;
    const stock = Number.parseInt(form.product.stock_limit, 10);
    return Number.isInteger(stock) && stock > 0 ? Math.round(price * stock * 100) / 100 : 0;
  })();

  return (
    <DashboardModal
      open
      onClose={() => !saving && !uploading && onClose()}
      title={campaign ? 'Edit fundraiser' : 'New fundraiser'}
      description={isSale ? 'One item per fundraiser. It shows in the Shop while orders are open.' : 'A donation fundraiser tracks money toward a goal.'}
      size="xl"
      footer={
        <>
          <AdminGhostButton disabled={saving || uploading} onClick={onClose}>
            Cancel
          </AdminGhostButton>
          {canPublish && form.status === 'draft' ? (
            <AdminGhostButton disabled={saving || uploading} onClick={() => void submit('draft')}>
              Save draft
            </AdminGhostButton>
          ) : null}
          <AdminPrimaryButton
            loading={saving}
            disabled={uploading}
            onClick={() => void submit(canPublish && form.status === 'draft' ? 'active' : undefined)}
          >
            {canPublish && form.status === 'draft' ? 'Save & open orders' : 'Save changes'}
          </AdminPrimaryButton>
        </>
      }
    >
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ['sale', ShoppingBag, 'Product sale', 'Sell items like shirts, food, merch'],
              ['general', HandHeart, 'Donation fundraiser', 'Collect money toward a goal'],
            ] as const
          ).map(([value, Icon, title, sub]) => (
            <button
              key={value}
              type="button"
              onClick={() => setForm((f) => ({ ...f, campaign_type: value }))}
              className={`flex items-start gap-3 rounded-2xl p-3 text-left transition shadow-[inset_0_0_0_1px_var(--cs-line)] ${
                form.campaign_type === value ? 'bg-gold/12 shadow-[inset_0_0_0_1px_rgba(212,175,55,0.6)]' : 'hover:bg-white/[0.03]'
              }`}
            >
              <Icon className={`mt-0.5 h-5 w-5 ${form.campaign_type === value ? 'text-gold' : 'text-white/45'}`} />
              <span>
                <span className="block text-sm font-semibold">{title}</span>
                <span className="block text-xs text-white/50">{sub}</span>
              </span>
            </button>
          ))}
        </div>

        {isSale ? (
          <section className="grid gap-3">
            <div className="flex items-center gap-2">
              <Gift className="h-4 w-4 text-gold" />
              <span className="cs-tile-title">Item</span>
              <span className="text-xs text-white/45">What this fundraiser sells</span>
            </div>
            <ProductCard product={form.product} onChange={patchProduct} onBusyChange={setBusy} />
          </section>
        ) : null}

        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {!isSale ? (
            <AdminField label="Fundraiser name" htmlFor="dr-name" required className="md:col-span-2">
              <input
                id="dr-name"
                autoFocus={!campaign}
                className={adminInputClass()}
                value={form.name}
                placeholder="e.g. Christmas outreach 2026"
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </AdminField>
          ) : null}
          <AdminField label="Orders open" htmlFor="dr-start" required>
            <input
              id="dr-start"
              type="date"
              className={adminInputClass()}
              value={form.start_date}
              onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
            />
          </AdminField>
          <AdminField label="Orders close" htmlFor="dr-end" required>
            <input
              id="dr-end"
              type="date"
              className={adminInputClass()}
              value={form.end_date}
              onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
            />
          </AdminField>
          <AdminField label={isSale ? 'Goal ₱ (optional)' : 'Goal ₱'} htmlFor="dr-goal" required={!isSale}>
            <input
              id="dr-goal"
              inputMode="decimal"
              className={adminInputClass()}
              value={form.goal_amount}
              placeholder={isSale ? (autoGoal ? `${autoGoal} (price × stock)` : 'Leave empty if none') : '20000'}
              onChange={(e) => setForm((f) => ({ ...f, goal_amount: e.target.value.replace(/[^0-9.]/g, '') }))}
            />
          </AdminField>
          {campaign ? (
            <AdminField label="Status" htmlFor="dr-status">
              <select
                id="dr-status"
                className={adminInputClass()}
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as CampaignItem['status'] }))}
              >
                <option value="draft">Draft — hidden</option>
                <option value="active">Active — open for orders</option>
                <option value="completed">Completed — closed</option>
              </select>
            </AdminField>
          ) : null}
          {!isSale ? (
            <AdminField label="Short description" htmlFor="dr-sum" className="md:col-span-2">
              <textarea
                id="dr-sum"
                rows={2}
                maxLength={600}
                className={adminInputClass()}
                value={form.summary}
                placeholder="Every peso goes to our community service projects."
                onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
              />
            </AdminField>
          ) : null}
        </section>


        {isSale ? (
          <section className="grid gap-3">
            <div className="flex items-center gap-2">
              <QrCode className="h-4 w-4 text-gold" />
              <span className="cs-tile-title">Payment QR codes</span>
              <span className="text-xs text-white/45">Shown to buyers right after they order</span>
            </div>
            <PaymentMethodsEditor
              value={form.payment_methods}
              onChange={(payment_methods) => setForm((f) => ({ ...f, payment_methods }))}
              onBusyChange={setBusy}
            />
          </section>
        ) : null}
        <button type="submit" hidden />
      </form>
    </DashboardModal>
  );
}
