'use client';

import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Gift, HandHeart, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { AdminGhostButton, AdminPrimaryButton } from '@/components/admin/AdminButtons';
import { sendJson } from '@/components/admin/AdminDataProvider';
import { AdminField, adminInputClass } from '@/components/admin/AdminFormFields';
import { DashboardModal } from '@/components/admin/DashboardModal';
import { useAdminToast } from '@/components/admin/ToastContext';
import type { CampaignItem } from '@/components/admin/types';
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
      products: [emptyProduct()],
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
    products: c.products.map<ProductDraft>((p) => ({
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
      is_active: p.is_active,
      sold: p.sold,
    })),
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
  index,
  total,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
  onBusyChange,
}: {
  product: ProductDraft;
  index: number;
  total: number;
  onChange: (patch: Partial<ProductDraft>) => void;
  onMove: (dir: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const id = product.key;
  return (
    <div className={`rounded-2xl bg-black/25 p-4 shadow-[inset_0_0_0_1px_var(--cs-line)] ${product.is_active ? '' : 'opacity-60'}`}>
      <div className="mb-3 flex items-center gap-2">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-gold/15 font-mono text-xs text-gold">{index + 1}</span>
        <span className="truncate text-sm font-semibold text-white/85">{product.name || 'New product'}</span>
        {product.sold > 0 ? <span className="cs-chip">{product.sold} sold</span> : null}
        {!product.is_active ? <span className="cs-chip" data-tone="muted">Hidden</span> : null}
        <div className="ml-auto flex gap-1">
          <button type="button" className="cs-icon-btn !h-8 !w-8" title="Move up" disabled={index === 0} onClick={() => onMove(-1)}>
            <ArrowUp />
          </button>
          <button type="button" className="cs-icon-btn !h-8 !w-8" title="Move down" disabled={index === total - 1} onClick={() => onMove(1)}>
            <ArrowDown />
          </button>
          <button
            type="button"
            className="cs-icon-btn !h-8 !w-8"
            title={product.is_active ? 'Hide from buyers' : 'Show to buyers'}
            onClick={() => onChange({ is_active: !product.is_active })}
          >
            {product.is_active ? <Eye /> : <EyeOff />}
          </button>
          <button type="button" className="cs-icon-btn !h-8 !w-8" title="Duplicate" onClick={onDuplicate}>
            <Copy />
          </button>
          <button type="button" className="cs-icon-btn !h-8 !w-8 hover:!text-[var(--cs-red)]" title="Remove" onClick={onRemove}>
            <Trash2 />
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-[1fr_1.4fr]">
        <PhotoPicker
          compact
          max={4}
          value={product.image_urls}
          onChange={(next) => onChange({ image_urls: typeof next === 'function' ? next(product.image_urls) : next })}
          onBusyChange={onBusyChange}
        />
        <div className="grid gap-3">
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <AdminField label="Product name" htmlFor={`${id}-name`} required>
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
                  onChange={(e) => onChange({ hasChoice: e.target.checked })}
                />
                Buyer picks an option
              </label>
              {product.hasChoice ? (
                <div className="grid gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {Object.keys(CHOICE_PRESETS).map((label) => (
                      <button
                        key={label}
                        type="button"
                        className={`rounded-full px-3 py-1 text-xs shadow-[inset_0_0_0_1px_var(--cs-line)] ${
                          product.option_label === label ? 'bg-gold/20 text-gold' : 'text-white/60 hover:text-white'
                        }`}
                        onClick={() =>
                          onChange({
                            option_label: label,
                            options: product.options.length ? product.options : CHOICE_PRESETS[label],
                          })
                        }
                      >
                        {label}
                      </button>
                    ))}
                    <input
                      aria-label="Custom option name"
                      className="w-28 rounded-full bg-transparent px-3 py-1 text-xs shadow-[inset_0_0_0_1px_var(--cs-line)] outline-none"
                      value={product.option_label}
                      onChange={(e) => onChange({ option_label: e.target.value })}
                      placeholder="Custom…"
                    />
                  </div>
                  <ChipInput
                    value={product.options}
                    onChange={(options) => onChange({ options })}
                    placeholder={`Type a ${product.option_label.toLowerCase() || 'choice'} and press Enter`}
                  />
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
  const patchProduct = (key: string, patch: Partial<ProductDraft>) =>
    setForm((f) => ({ ...f, products: f.products.map((p) => (p.key === key ? { ...p, ...patch } : p)) }));

  const submit = async (statusOverride?: CampaignItem['status']) => {
    if (uploading) return;
    const status = statusOverride ?? form.status;
    const payload = {
      name: form.name,
      slug: form.slug,
      campaign_type: form.campaign_type,
      status,
      goal_amount: form.goal_amount,
      start_date: form.start_date,
      end_date: form.end_date,
      summary: form.summary,
      description: form.description,
      image_urls: form.image_urls,
      products: isSale
        ? form.products.map((p) => ({
            id: p.id,
            name: p.name,
            description: p.description,
            price: p.price,
            image_urls: p.image_urls,
            option_label: p.hasChoice ? p.option_label : null,
            options: p.hasChoice ? p.options : [],
            stock_limit: p.stock_limit,
            is_active: p.is_active,
          }))
        : [],
    };
    setSaving(true);
    try {
      if (campaign) await sendJson(`/api/admin/funds/campaigns/${campaign.id}`, 'PUT', payload, 'Could not save the drive.');
      else await sendJson('/api/admin/funds/campaigns', 'POST', payload, 'Could not create the drive.');
      toast('success', status === 'active' ? 'Drive saved and open for orders.' : 'Drive saved.');
      onSaved();
      onClose();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not save the drive.');
    } finally {
      setSaving(false);
    }
  };

  const canPublish = !campaign || campaign.status === 'draft';

  return (
    <DashboardModal
      open
      onClose={() => !saving && !uploading && onClose()}
      title={campaign ? 'Edit drive' : 'New fundraising drive'}
      description={isSale ? 'A sale shows on the home page with its products while it is Active.' : 'A donation drive tracks money toward a goal.'}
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
              ['general', HandHeart, 'Donation drive', 'Collect money toward a goal'],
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

        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <AdminField label="Drive name" htmlFor="dr-name" required className="md:col-span-2">
            <input
              id="dr-name"
              autoFocus={!campaign}
              className={adminInputClass()}
              value={form.name}
              placeholder="e.g. Brotherhood Merch Drive 2026"
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </AdminField>
          <AdminField label="Goal ₱" htmlFor="dr-goal" required>
            <input
              id="dr-goal"
              inputMode="decimal"
              className={adminInputClass()}
              value={form.goal_amount}
              placeholder="20000"
              onChange={(e) => setForm((f) => ({ ...f, goal_amount: e.target.value.replace(/[^0-9.]/g, '') }))}
            />
          </AdminField>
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
          <AdminField label="Short pitch (shown on the home page)" htmlFor="dr-sum" className="md:col-span-2">
            <textarea
              id="dr-sum"
              rows={2}
              maxLength={600}
              className={adminInputClass()}
              value={form.summary}
              placeholder="Every purchase funds our chapter's community service projects."
              onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
            />
          </AdminField>
          <AdminField label="Details, payment and pickup info" htmlFor="dr-desc" className="md:col-span-2">
            <textarea
              id="dr-desc"
              rows={3}
              className={adminInputClass()}
              value={form.description}
              placeholder="Pay cash or GCash to any officer. Claim at the chapter hall on Saturdays."
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </AdminField>
          <div className="md:col-span-2">
            <PhotoPicker label="Banner photos" value={form.image_urls} onChange={(next) => setForm((f) => ({ ...f, image_urls: typeof next === 'function' ? next(f.image_urls) : next }))} onBusyChange={setBusy} />
          </div>
          {isSale ? (
            <AdminField label="Page link" htmlFor="dr-slug" className="md:col-span-2">
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-xs text-white/40">/fundraising/</span>
                <input
                  id="dr-slug"
                  className={adminInputClass()}
                  value={form.slug}
                  placeholder="made from the name if empty"
                  onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                />
              </div>
            </AdminField>
          ) : null}
        </section>

        {isSale ? (
          <section className="grid gap-3">
            <div className="flex items-center gap-2">
              <Gift className="h-4 w-4 text-gold" />
              <span className="cs-tile-title">Products</span>
              <span className="text-xs text-white/45">{form.products.length} item{form.products.length === 1 ? '' : 's'}</span>
            </div>
            {form.products.map((p, index) => (
              <ProductCard
                key={p.key}
                product={p}
                index={index}
                total={form.products.length}
                onChange={(patch) => patchProduct(p.key, patch)}
                onBusyChange={setBusy}
                onMove={(dir) =>
                  setForm((f) => {
                    const list = [...f.products];
                    const [moved] = list.splice(index, 1);
                    list.splice(index + dir, 0, moved);
                    return { ...f, products: list };
                  })
                }
                onDuplicate={() =>
                  setForm((f) => {
                    const list = [...f.products];
                    list.splice(index + 1, 0, { ...p, key: newKey(), id: null, sold: 0, name: `${p.name} (copy)` });
                    return { ...f, products: list };
                  })
                }
                onRemove={() => {
                  if (p.sold > 0) {
                    patchProduct(p.key, { is_active: false });
                    toast('error', `${p.name} already has orders, so it was hidden instead of removed.`);
                    return;
                  }
                  setForm((f) => ({ ...f, products: f.products.filter((x) => x.key !== p.key) }));
                }}
              />
            ))}
            <button
              type="button"
              className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-gold/30 py-4 text-sm text-gold/80 transition hover:border-gold/60 hover:bg-gold/[0.05]"
              onClick={() => setForm((f) => ({ ...f, products: [...f.products, emptyProduct()] }))}
            >
              <Plus className="h-4 w-4" /> Add product
            </button>
          </section>
        ) : null}
        <button type="submit" hidden />
      </form>
    </DashboardModal>
  );
}
