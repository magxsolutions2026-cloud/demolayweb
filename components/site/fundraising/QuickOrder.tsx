'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Check, CheckCircle2, Copy, Download, IdCard, ImagePlus, Minus, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import type { CampaignProduct, PaymentMethod, PublicCampaign } from '@/lib/campaigns';
import { CHAPTERS } from '@/lib/chapters';
import { shrinkImage } from '@/lib/shrinkImage';
import { peso } from './format';

const MAX_QTY = 24;

type Placed = {
  referenceCode: string;
  totalAmount: number;
  emailed: boolean;
  /** Fresh from the server, so a QR added after the page loaded still shows. */
  paymentMethods?: PaymentMethod[];
};

type Selection = { option: string | null; quantity: number };

const fieldClass =
  'w-full rounded-xl bg-black/40 px-3.5 py-2.5 text-sm text-foreground ring-1 ring-white/10 outline-none transition placeholder:text-foreground/30 focus:ring-gold/60';
const labelClass = 'grid gap-1.5 text-xs uppercase tracking-[0.14em] text-foreground/55';

const fold = (v: string) =>
  v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const SEARCHABLE = CHAPTERS.map((name) => ({ name, key: fold(name), no: name.match(/(\d+)$/)?.[1] ?? '' }));

/** Free-text chapter field with suggestions from the chapter list (matches names or the chapter number). */
function ChapterInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);

  const matches = useMemo(() => {
    const q = fold(value);
    if (!q) return [];
    const digits = q.replace(/\D/g, '');
    const words = q.split(' ').filter((w) => w && w !== 'chapter' && w !== 'no');
    return SEARCHABLE.filter((c) =>
      digits && /^\d+$/.test(q.replace(/\s|no/g, '')) ? c.no === digits || c.no.startsWith(digits) : words.every((w) => c.key.includes(w)),
    )
      .filter((c) => c.name !== value)
      .slice(0, 8);
  }, [value]);

  const show = focused && matches.length > 0;
  const pick = (name: string) => {
    onChange(name);
    setFocused(false);
  };

  return (
    <div className="relative">
      <input
        required
        role="combobox"
        aria-expanded={show}
        aria-controls="chapter-suggestions"
        aria-autocomplete="list"
        autoComplete="off"
        placeholder="Type your chapter name or number"
        className={fieldClass}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setActive(0);
          setFocused(true);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 120)}
        onKeyDown={(e) => {
          if (!show) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => Math.min(matches.length - 1, i + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => Math.max(0, i - 1));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            pick(matches[active].name);
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            setFocused(false);
          }
        }}
      />
      {show ? (
        <ul
          id="chapter-suggestions"
          role="listbox"
          className="absolute inset-x-0 top-full z-10 mt-1 max-h-56 overflow-y-auto rounded-xl bg-[#17110f] py-1 text-sm normal-case tracking-normal shadow-2xl ring-1 ring-gold/30"
        >
          {matches.map((c, i) => (
            <li
              key={c.name}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(c.name);
              }}
              onMouseEnter={() => setActive(i)}
              className={`cursor-pointer px-3.5 py-2 ${i === active ? 'bg-gold/15 text-gold' : 'text-foreground/80'}`}
            >
              {c.name}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      onClick={() => {
        void navigator.clipboard?.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs text-gold ring-1 ring-gold/30 hover:bg-gold/10"
    >
      {done ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
      {done ? 'Copied' : 'Copy'}
    </button>
  );
}

/** After paying: buyer sends the GCash/bank reference number and/or a receipt screenshot. */
function ProofForm({ slug, referenceCode, email }: { slug: string; referenceCode: string; email: string }) {
  const [paymentRef, setPaymentRef] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const send = async () => {
    if (!paymentRef.trim() && !file) {
      setError('Enter the reference number or attach a screenshot.');
      return;
    }
    setError('');
    setSending(true);
    try {
      const body = new FormData();
      body.append('reference_code', referenceCode);
      body.append('email', email);
      body.append('payment_ref', paymentRef);
      if (file) body.append('file', await shrinkImage(file));
      const res = await fetch(`/api/campaigns/${slug}/payment-proof`, { method: 'POST', body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not send your proof.');
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send your proof.');
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <p className="mt-5 flex items-center gap-2 rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200 ring-1 ring-emerald-400/30">
        <Check className="h-4 w-4" /> Proof sent — we’ll confirm your payment soon.
      </p>
    );
  }

  return (
    <div className="mt-5 rounded-2xl bg-black/30 p-4 ring-1 ring-white/10">
      <p className="text-sm font-semibold text-foreground">Already paid? Send proof</p>
      <p className="mt-0.5 text-xs text-foreground/50">Helps us confirm your payment faster.</p>
      <input
        className={`${fieldClass} mt-3`}
        placeholder="GCash / bank reference no."
        inputMode="text"
        value={paymentRef}
        onChange={(e) => setPaymentRef(e.target.value)}
      />
      {file ? (
        <p className="mt-2 flex items-center gap-2 text-xs text-foreground/70">
          <span className="truncate">{file.name}</span>
          <button type="button" className="text-rose-300 hover:underline" onClick={() => setFile(null)}>
            Remove
          </button>
        </p>
      ) : (
        <label className="mt-2 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-gold/30 px-3 py-2.5 text-sm text-foreground/60 transition hover:border-gold/60">
          <ImagePlus className="h-4 w-4 text-gold/70" /> Attach receipt screenshot
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              setFile(e.currentTarget.files?.[0] ?? null);
              e.currentTarget.value = '';
            }}
          />
        </label>
      )}
      {error ? <p className="mt-2 text-xs text-rose-300">{error}</p> : null}
      <button
        type="button"
        onClick={() => void send()}
        disabled={sending}
        className="mt-3 w-full rounded-full bg-white/10 py-2.5 text-sm font-semibold text-foreground ring-1 ring-gold/40 transition hover:bg-gold/15 disabled:opacity-50"
      >
        {sending ? 'Sending…' : 'Send proof'}
      </button>
    </div>
  );
}

/** Shown after ordering: amount, reference code and the drive's payment QR codes. */
function PaymentView({
  placed,
  methods,
  slug,
  email,
  onDone,
}: {
  placed: Placed;
  methods: PaymentMethod[];
  slug: string;
  email: string;
  onDone: () => void;
}) {
  const [tab, setTab] = useState(0);
  const method = methods[Math.min(tab, methods.length - 1)];

  return (
    <div>
      <div className="flex items-center gap-3 rounded-2xl bg-emerald-500/10 px-4 py-3 ring-1 ring-emerald-400/30">
        <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-400" />
        <p className="text-sm text-foreground/80">
          Order placed{placed.emailed ? ' — a copy was sent to your email.' : '.'}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-black/30 p-3 ring-1 ring-white/10">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-foreground/50">Amount to pay</p>
          <p className="mt-1 font-serif text-2xl font-bold text-gold">{peso(placed.totalAmount)}</p>
        </div>
        <div className="rounded-2xl bg-black/30 p-3 ring-1 ring-white/10">
          <p className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.18em] text-foreground/50">
            Reference <CopyButton text={placed.referenceCode} label="reference code" />
          </p>
          <p className="mt-1 font-mono text-lg font-bold tracking-[0.12em] text-foreground">{placed.referenceCode}</p>
        </div>
      </div>

      {method ? (
        <div className="mt-4">
          {methods.length > 1 ? (
            <div className="mb-3 flex flex-wrap gap-2" role="tablist">
              {methods.map((m, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={i === tab}
                  onClick={() => setTab(i)}
                  className={`rounded-full px-4 py-1.5 text-sm transition ${
                    i === tab ? 'bg-gold font-semibold text-[#140a0c]' : 'bg-white/5 text-foreground/75 ring-1 ring-white/10 hover:ring-gold/50'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          ) : null}
          <div className="rounded-2xl bg-white p-3">
            {method.qr_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={method.qr_url} alt={`${method.label} QR code`} className="mx-auto aspect-square w-full max-w-[260px] object-contain" />
            ) : null}
            <div className="mt-2 text-center text-[#140a0c]">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#730e1b]">{method.label}</p>
              {method.account_name ? <p className="text-sm font-semibold">{method.account_name}</p> : null}
              {method.account_number ? (
                <p className="mt-0.5 flex items-center justify-center gap-2 font-mono text-sm">
                  {method.account_number}
                  <button
                    type="button"
                    className="text-[#730e1b] underline"
                    onClick={() => void navigator.clipboard?.writeText(method.account_number ?? '')}
                  >
                    copy
                  </button>
                </p>
              ) : null}
            </div>
          </div>
          {method.qr_url ? (
            <a
              href={method.qr_url}
              download
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 text-xs text-gold hover:underline"
            >
              <Download className="h-3.5 w-3.5" /> Save QR image
            </a>
          ) : null}
          <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-foreground/75">
            <li>Scan the QR in your {method.label} app, or send to the number above.</li>
            <li>
              Pay exactly <strong className="text-gold">{peso(placed.totalAmount)}</strong> and put{' '}
              <strong className="font-mono text-foreground">{placed.referenceCode}</strong> in the message.
            </li>
            <li>We’ll confirm your payment and tell you when it’s ready to claim.</li>
          </ol>
          <ProofForm slug={slug} referenceCode={placed.referenceCode} email={email} />
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border-l-2 border-gold bg-gold/5 p-4 text-sm leading-relaxed text-foreground/75">
          <strong className="text-foreground">Next:</strong> pay any chapter officer and show your reference code. We’ll let you know
          when it’s ready to claim.
        </div>
      )}

      <button type="button" onClick={onDone} className="cta-primary mt-6 w-full text-sm uppercase tracking-[0.18em]">
        Done
      </button>
    </div>
  );
}

/** Optional DeMolay ID photo: pick, preview, remove. */
function IdPhotoField({ file, onChange }: { file: File | null; onChange: (f: File | null) => void }) {
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  return (
    <div className={labelClass}>
      <span>
        DeMolay ID <span className="normal-case tracking-normal text-foreground/35">(optional)</span>
      </span>
      {file && preview ? (
        <div className="flex items-center gap-3 rounded-xl bg-black/40 p-2 ring-1 ring-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Your DeMolay ID" className="h-14 w-20 rounded-lg object-cover" />
          <span className="min-w-0 flex-1 truncate text-sm normal-case tracking-normal text-foreground/75">{file.name}</span>
          <button type="button" onClick={() => onChange(null)} className="px-2 text-xs normal-case tracking-normal text-rose-300 hover:underline">
            Remove
          </button>
        </div>
      ) : (
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-gold/30 px-3.5 py-3 text-sm normal-case tracking-normal text-foreground/60 transition hover:border-gold/60 hover:bg-gold/[0.04]">
          <IdCard className="h-5 w-5 text-gold/70" />
          Upload a photo of your ID
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              onChange(e.currentTarget.files?.[0] ?? null);
              e.currentTarget.value = '';
            }}
          />
        </label>
      )}
      <span className="normal-case tracking-normal text-[11px] text-foreground/35">Only chapter officers can see it.</span>
    </div>
  );
}

const emptyForm = { name: '', chapter: '', email: '', phone: '', notes: '', website: '' };

/** Buyer details modal: summary, form, then the reference code. Rendered into <body>. */
function OrderModal({
  campaign,
  product,
  selection,
  onClose,
  onPlaced,
}: {
  campaign: PublicCampaign;
  product: CampaignProduct;
  selection: Selection;
  onClose: () => void;
  onPlaced: () => void;
}) {
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [placed, setPlaced] = useState<Placed | null>(null);
  const [idFile, setIdFile] = useState<File | null>(null);
  const total = product.price * selection.quantity;
  const summary = `${selection.option ? `${selection.option} × ` : '× '}${selection.quantity}`;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !sending && onClose();
    window.addEventListener('keydown', onKey);
    const html = document.documentElement;
    const prev = { body: document.body.style.overflow, html: html.style.overflow };
    document.body.style.overflow = 'hidden';
    html.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev.body;
      html.style.overflow = prev.html;
    };
  }, [onClose, sending]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSending(true);
    try {
      let idPhotoPath: string | null = null;
      if (idFile) {
        const body = new FormData();
        body.append('file', await shrinkImage(idFile));
        const up = await fetch(`/api/campaigns/${campaign.slug}/id-upload`, { method: 'POST', body });
        const upData = await up.json().catch(() => ({}));
        if (!up.ok) throw new Error(upData.error || 'Could not upload your ID photo.');
        idPhotoPath = upData.path;
      }
      const res = await fetch(`/api/campaigns/${campaign.slug}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          id_photo_path: idPhotoPath,
          items: [{ productId: product.id, option: selection.option, quantity: selection.quantity }],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not place the order.');
      setPlaced(data);
      onPlaced();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place the order.');
    } finally {
      setSending(false);
    }
  };

  return createPortal(
    <motion.div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(e) => e.target === e.currentTarget && !sending && onClose()}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={placed ? 'Pay for your order' : 'Place your order'}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-gold/25 bg-[#0f0b0d] shadow-2xl sm:max-w-md sm:rounded-3xl"
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <span
            className="h-12 w-12 shrink-0 rounded-xl bg-black/40 bg-cover bg-center ring-1 ring-white/10"
            style={product.image_urls[0] ? { backgroundImage: `url(${product.image_urls[0]})` } : undefined}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-serif font-bold text-foreground">{product.name}</p>
            <p className="text-sm text-foreground/60">
              {summary} · <span className="font-semibold text-gold">{peso(total)}</span>
            </p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} disabled={sending} className="text-foreground/55 hover:text-gold">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
          {placed ? (
            <PaymentView
              placed={placed}
              methods={placed.paymentMethods ?? campaign.payment_methods}
              slug={campaign.slug}
              email={form.email}
              onDone={onClose}
            />
          ) : (
            <form id="quick-order-form" onSubmit={submit} className="grid gap-3">
              {/* Bot trap: hidden from people, bots fill it in. */}
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="absolute -left-[9999px] h-0 w-0 opacity-0"
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
              />
              <label className={labelClass}>
                Full name *
                <input required autoFocus autoComplete="name" className={fieldClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </label>
              <label className={labelClass}>
                Chapter *
                <ChapterInput value={form.chapter} onChange={(chapter) => setForm({ ...form, chapter })} />
              </label>
              <label className={labelClass}>
                Email *
                <input
                  required
                  type="email"
                  autoComplete="email"
                  className={fieldClass}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </label>
              <label className={labelClass}>
                Mobile number
                <input
                  type="tel"
                  autoComplete="tel"
                  placeholder="09xx xxx xxxx"
                  className={fieldClass}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </label>
              <label className={labelClass}>
                Note
                <textarea
                  rows={2}
                  placeholder="Pickup preference, name to print…"
                  className={fieldClass}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </label>
              <IdPhotoField file={idFile} onChange={setIdFile} />
              {error ? <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-300">{error}</p> : null}
            </form>
          )}
        </div>

        {!placed ? (
          <div className="border-t border-white/10 px-5 py-4">
            <button
              type="submit"
              form="quick-order-form"
              disabled={sending}
              className="cta-primary w-full text-sm uppercase tracking-[0.18em] disabled:opacity-50"
            >
              {sending ? 'Placing order…' : `Place order · ${peso(total)}`}
            </button>
            <p className="mt-2.5 text-center text-[11px] text-foreground/40">
              {campaign.payment_methods.length
                ? `You’ll see the ${campaign.payment_methods.map((m) => m.label).join(' / ')} QR after placing your order.`
                : 'Pay a chapter officer after ordering.'}
            </p>
          </div>
        ) : null}
      </motion.div>
    </motion.div>,
    document.body,
  );
}

/** Size pills + quantity + Order button on the home card; Order opens the details modal. */
export default function QuickOrder({ campaign, product }: { campaign: PublicCampaign; product: CampaignProduct }) {
  const needsOption = product.options.length > 0;
  const [option, setOption] = useState<string | null>(product.options.length === 1 ? product.options[0] : null);
  const [qty, setQty] = useState(1);
  const [open, setOpen] = useState(false);
  const [soldNow, setSoldNow] = useState(0);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const remaining = product.remaining == null ? null : Math.max(0, product.remaining - soldNow);
  const maxQty = Math.min(MAX_QTY, remaining ?? MAX_QTY);
  const soldOut = remaining === 0;
  const canOrder = campaign.is_open && !soldOut && (!needsOption || !!option) && qty >= 1 && qty <= maxQty;

  const buttonLabel = !campaign.is_open
    ? 'Orders closed'
    : soldOut
      ? 'Sold out'
      : needsOption && !option
        ? `Choose a ${product.option_label?.toLowerCase() || 'option'}`
        : `Order · ${peso(product.price * qty)}`;

  return (
    <div className="mt-6">
      {needsOption ? (
        <fieldset>
          <legend className="font-mono text-[10px] uppercase tracking-[0.2em] text-foreground/50">{product.option_label}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {product.options.map((o) => (
              <button
                key={o}
                type="button"
                aria-pressed={option === o}
                onClick={() => setOption(o)}
                disabled={!campaign.is_open || soldOut}
                className={`min-w-[2.75rem] rounded-full px-4 py-1.5 text-sm transition disabled:opacity-40 ${
                  option === o
                    ? 'bg-gold font-semibold text-[#140a0c] shadow-[0_0_14px_rgba(212,175,55,0.45)]'
                    : 'bg-white/5 text-foreground/80 ring-1 ring-white/10 hover:ring-gold/50'
                }`}
              >
                {o}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="flex items-center rounded-full bg-black/30 ring-1 ring-white/10">
          <button
            type="button"
            aria-label="Fewer"
            className="grid h-11 w-11 place-items-center text-foreground/70 transition hover:text-gold disabled:opacity-25"
            disabled={qty <= 1 || soldOut}
            onClick={() => setQty((q) => Math.max(1, q - 1))}
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-8 text-center font-semibold tabular-nums">{qty}</span>
          <button
            type="button"
            aria-label="More"
            className="grid h-11 w-11 place-items-center text-foreground/70 transition hover:text-gold disabled:opacity-25"
            disabled={qty >= maxQty || soldOut}
            onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <button
          type="button"
          disabled={!canOrder}
          onClick={() => setOpen(true)}
          className="cta-primary btn-shine min-w-[12rem] flex-1 text-sm uppercase tracking-[0.18em] disabled:opacity-40 sm:flex-none"
        >
          {buttonLabel}
        </button>
      </div>
      {remaining != null && remaining > 0 ? (
        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.16em] text-amber-200/80">{remaining} left</p>
      ) : null}

      {mounted ? (
        <AnimatePresence>
          {open ? (
            <OrderModal
              campaign={campaign}
              product={product}
              selection={{ option, quantity: qty }}
              onClose={() => setOpen(false)}
              onPlaced={() => {
                setSoldNow((n) => n + qty);
                setQty(1);
                if (product.options.length > 1) setOption(null);
              }}
            />
          ) : null}
        </AnimatePresence>
      ) : null}
    </div>
  );
}
