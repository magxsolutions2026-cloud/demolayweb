"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, CheckCircle2, ChevronLeft, Copy, Minus, Package, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { CampaignProduct, PublicCampaign } from "@/lib/campaigns";

type CartLine = { productId: number; option: string | null; quantity: number };
type Placed = {
  referenceCode: string;
  totalAmount: number;
  emailed: boolean;
  items: { product_name: string; option_value: string | null; quantity: number; line_total: number }[];
};

const MAX_QTY = 24;
const peso = (n: number) => `₱${n.toLocaleString("en-PH", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const lineKey = (l: Pick<CartLine, "productId" | "option">) => `${l.productId}::${l.option ?? ""}`;

const CART_EVENT = "dm47-cart-change";

/** Cart kept in localStorage (per drive), shared by every view on the page. */
function useStoredCart(slug: string) {
  const storageKey = `dm47-cart-${slug}`;
  const raw = useSyncExternalStore(
    (cb) => {
      window.addEventListener(CART_EVENT, cb);
      window.addEventListener("storage", cb);
      return () => {
        window.removeEventListener(CART_EVENT, cb);
        window.removeEventListener("storage", cb);
      };
    },
    () => {
      try {
        return localStorage.getItem(storageKey);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const cart = useMemo<CartLine[]>(() => {
    try {
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [raw]);

  const setCart = useCallback(
    (next: CartLine[] | ((prev: CartLine[]) => CartLine[])) => {
      let current: CartLine[] = [];
      try {
        current = JSON.parse(localStorage.getItem(storageKey) || "[]");
      } catch {
        /* ignore */
      }
      const value = typeof next === "function" ? next(current) : next;
      try {
        localStorage.setItem(storageKey, JSON.stringify(value));
      } catch {
        /* storage unavailable: cart lives only for this render */
      }
      window.dispatchEvent(new Event(CART_EVENT));
    },
    [storageKey],
  );
  return [cart, setCart] as const;
}

type SetCart = ReturnType<typeof useStoredCart>[1];

/* ------------------------------------------------------------------ shared pieces */

/** Main photo with thumbnails, stock badge and sold-out overlay. */
function Gallery({ product }: { product: CampaignProduct }) {
  const [photo, setPhoto] = useState(0);
  const image = product.image_urls[photo];
  return (
    <div className="relative z-10">
      <div className="relative aspect-square overflow-hidden rounded-[1.1rem] bg-black/40">
        <AnimatePresence mode="wait">
          {image ? (
            <motion.img
              key={image}
              src={image}
              alt={product.name}
              initial={{ opacity: 0, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div className="grid h-full place-items-center bg-[radial-gradient(circle_at_30%_20%,rgba(212,175,55,0.18),transparent_60%)]">
              <Package className="h-12 w-12 text-gold/50" aria-hidden />
            </div>
          )}
        </AnimatePresence>
        {product.remaining === 0 ? (
          <span className="absolute inset-0 grid place-items-center bg-black/60 font-mono text-sm uppercase tracking-[0.3em] text-foreground/80">
            Sold out
          </span>
        ) : null}
      </div>
      {product.image_urls.length > 1 ? (
        <div className="mt-2 flex gap-2">
          {product.image_urls.map((url, i) => (
            <button
              key={url}
              type="button"
              aria-label={`Photo ${i + 1}`}
              onClick={() => setPhoto(i)}
              className={`h-12 w-12 overflow-hidden rounded-lg bg-cover bg-center ring-1 transition ${
                i === photo ? "ring-gold" : "opacity-60 ring-white/10 hover:opacity-100"
              }`}
              style={{ backgroundImage: `url(${url})` }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Stepper({
  value,
  onChange,
  canIncrease,
  disabled,
  label,
}: {
  value: number;
  onChange: (next: number) => void;
  canIncrease: boolean;
  disabled?: boolean;
  label: string;
}) {
  return (
    <div className="flex items-center rounded-full bg-black/30 ring-1 ring-white/10">
      <button
        type="button"
        aria-label={`Fewer ${label}`}
        className="grid h-9 w-9 place-items-center text-foreground/70 transition hover:text-gold disabled:opacity-25"
        disabled={disabled || value <= 0}
        onClick={() => onChange(value - 1)}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className={`w-7 text-center tabular-nums ${value ? "font-semibold text-foreground" : "text-foreground/40"}`}>{value}</span>
      <button
        type="button"
        aria-label={`More ${label}`}
        className="grid h-9 w-9 place-items-center text-foreground/70 transition hover:text-gold disabled:opacity-25"
        disabled={disabled || !canIncrease}
        onClick={() => onChange(value + 1)}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

type CheckoutFields = { name: string; email: string; phone: string; notes: string };

/** Form state + order POST. Clears the cart and calls `onPlaced` on success. */
function useCheckout(slug: string, lines: CartLine[], setCart: SetCart, onPlaced: () => void) {
  const [form, setForm] = useState<CheckoutFields>({ name: "", email: "", phone: "", notes: "" });
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [placed, setPlaced] = useState<Placed | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSending(true);
    try {
      const res = await fetch(`/api/campaigns/${slug}/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, items: lines }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not place the order.");
      setPlaced(data);
      setCart([]);
      onPlaced();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not place the order.");
    } finally {
      setSending(false);
    }
  };

  return { form, setForm, error, sending, placed, submit };
}

type Checkout = ReturnType<typeof useCheckout>;

const fieldClass =
  "w-full rounded-xl bg-black/40 px-3.5 py-2.5 text-sm text-foreground ring-1 ring-white/10 outline-none transition placeholder:text-foreground/30 focus:ring-gold/60";
const labelClass = "grid gap-1.5 text-xs uppercase tracking-[0.14em] text-foreground/55";

function CheckoutForm({ id, checkout }: { id: string; checkout: Checkout }) {
  const { form, setForm, error, submit } = checkout;
  return (
    <form id={id} onSubmit={submit} className="grid gap-3">
      <label className={labelClass}>
        Full name *
        <input required autoComplete="name" className={fieldClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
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
        Note for the chapter
        <textarea
          rows={2}
          placeholder="Pickup preference, name to print…"
          className={fieldClass}
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />
      </label>
      {error ? <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-300">{error}</p> : null}
    </form>
  );
}

function OrderPlaced({ placed, onAgain }: { placed: Placed; onAgain: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="text-center">
      <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
      <p className="mt-3 text-sm text-foreground/65">Thank you for supporting the chapter! Your reference code:</p>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(placed.referenceCode);
          setCopied(true);
        }}
        className="mx-auto mt-3 flex items-center gap-2 rounded-2xl border border-gold/40 bg-gold/10 px-5 py-3 font-mono text-2xl font-bold tracking-[0.15em] text-gold"
      >
        {placed.referenceCode}
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4 opacity-60" />}
      </button>
      <ul className="mt-5 space-y-1.5 text-left text-sm">
        {placed.items.map((i, idx) => (
          <li key={idx} className="flex justify-between gap-3">
            <span className="text-foreground/75">
              {i.quantity}× {i.product_name}
              {i.option_value ? <span className="text-foreground/45"> · {i.option_value}</span> : null}
            </span>
            <span className="tabular-nums">{peso(i.line_total)}</span>
          </li>
        ))}
        <li className="flex justify-between border-t border-white/10 pt-2 font-semibold">
          <span>Total</span>
          <span className="text-gold">{peso(placed.totalAmount)}</span>
        </li>
      </ul>
      <div className="mt-5 rounded-2xl border-l-2 border-gold bg-gold/5 p-4 text-left text-sm leading-relaxed text-foreground/75">
        <strong className="text-foreground">Next:</strong> pay any chapter officer (cash or GCash) and show this code. We’ll let you
        know when it’s ready to claim.
        {placed.emailed ? <span className="mt-2 block text-xs text-foreground/50">A copy was sent to your email.</span> : null}
      </div>
      <button type="button" onClick={onAgain} className="mt-5 text-sm text-gold hover:underline">
        Place another order
      </button>
    </div>
  );
}

const NO_PAYMENT_NOTE = "No online payment. Pay an officer after ordering.";

/* ------------------------------------------------------------------ one product per drive */

/** Photos on one side; per-option quantities, total and checkout on the other — all in one card. */
function SingleProductOrder({ campaign, cart, setCart }: { campaign: PublicCampaign; cart: CartLine[]; setCart: SetCart }) {
  const product = campaign.products[0];
  const [step, setStep] = useState<"pick" | "details" | "done">("pick");

  const choices: (string | null)[] = product.options.length ? product.options : [null];
  const lines = cart.filter((l) => l.productId === product.id && choices.includes(l.option ?? null) && l.quantity > 0);
  const qtyOf = (choice: string | null) => lines.find((l) => (l.option ?? null) === choice)?.quantity ?? 0;
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  const total = count * product.price;
  const left = product.remaining == null ? Infinity : product.remaining - count;
  const canOrder = campaign.is_open && product.remaining !== 0;

  const setQty = (choice: string | null, quantity: number) =>
    setCart((prev) => {
      const others = prev.filter((l) => !(l.productId === product.id && (l.option ?? null) === choice));
      const q = Math.max(0, Math.min(MAX_QTY, quantity));
      return q > 0 ? [...others, { productId: product.id, option: choice, quantity: q }] : others;
    });

  const ordered = choices.filter((c) => qtyOf(c) > 0);
  const recap = ordered.map((c) => (c ? `${c} ×${qtyOf(c)}` : `×${qtyOf(c)}`)).join(" · ");
  const checkout = useCheckout(campaign.slug, lines, setCart, () => setStep("done"));

  return (
    <article id={`item-${product.id}`} className="glass grid scroll-mt-28 gap-5 rounded-[1.4rem] p-3 md:grid-cols-2 md:gap-8 md:p-5">
      <Gallery product={product} />

      <div className="relative z-10 flex flex-col px-1 pb-1 md:pt-1">
        <div className="flex items-start justify-between gap-4">
          <h2 className="font-serif text-2xl font-bold leading-tight text-foreground md:text-3xl">{product.name}</h2>
          <span className="shrink-0 pt-1 font-serif text-2xl font-bold text-gold">{peso(product.price)}</span>
        </div>
        {product.description ? <p className="mt-2 text-sm leading-relaxed text-foreground/60">{product.description}</p> : null}

        {step === "done" && checkout.placed ? (
          <div className="mt-6">
            <OrderPlaced placed={checkout.placed} onAgain={() => setStep("pick")} />
          </div>
        ) : step === "details" ? (
          <div className="mt-6 flex flex-1 flex-col">
            <button type="button" onClick={() => setStep("pick")} className="inline-flex w-fit items-center gap-1 text-sm text-foreground/60 hover:text-gold">
              <ChevronLeft className="h-4 w-4" /> Change quantities
            </button>
            <p className="mt-3 rounded-xl bg-black/30 px-4 py-3 text-sm ring-1 ring-white/10">
              <span className="text-foreground/75">{recap}</span>
              <span className="float-right font-semibold text-gold">{peso(total)}</span>
            </p>
            <div className="mt-5">
              <CheckoutForm id="single-order-form" checkout={checkout} />
            </div>
            <div className="mt-auto pt-6">
              <button
                type="submit"
                form="single-order-form"
                disabled={checkout.sending || count === 0}
                className="cta-primary w-full text-sm uppercase tracking-[0.18em] disabled:opacity-50"
              >
                {checkout.sending ? "Placing order…" : `Place order · ${peso(total)}`}
              </button>
              <p className="mt-2.5 text-center text-[11px] text-foreground/40">{NO_PAYMENT_NOTE}</p>
            </div>
          </div>
        ) : (
          <div className="mt-6 flex flex-1 flex-col">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-foreground/50">
                {product.option_label ? `${product.option_label} & quantity` : "Quantity"}
              </p>
              {product.remaining != null && product.remaining > 0 ? (
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-amber-200/80">{Math.max(left, 0)} left</p>
              ) : null}
            </div>

            <ul className={`mt-3 grid gap-2 ${choices.length > 1 ? "sm:grid-cols-2" : ""}`}>
              {choices.map((choice) => {
                const q = qtyOf(choice);
                return (
                  <li
                    key={choice ?? "qty"}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2 ring-1 transition ${
                      q > 0 ? "bg-gold/[0.07] ring-gold/60" : "bg-white/[0.03] ring-white/10"
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate font-semibold ${q > 0 ? "text-gold" : "text-foreground/85"}`}>{choice ?? product.name}</span>
                      <span className="block h-4 text-xs tabular-nums text-foreground/45">{q > 0 ? peso(q * product.price) : ""}</span>
                    </span>
                    <Stepper
                      label={choice ?? product.name}
                      value={q}
                      onChange={(next) => setQty(choice, next)}
                      canIncrease={q < MAX_QTY && left > 0}
                      disabled={!canOrder}
                    />
                  </li>
                );
              })}
            </ul>

            <div className="mt-auto pt-6">
              <div className="flex items-center gap-4 border-t border-white/10 pt-5">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-foreground/50">{count ? `${count} item${count === 1 ? "" : "s"}` : "Nothing selected yet"}</p>
                  <p className="font-serif text-2xl font-bold text-gold">{peso(total)}</p>
                </div>
                <button
                  type="button"
                  disabled={!count || !canOrder}
                  onClick={() => setStep("details")}
                  className="cta-primary text-sm uppercase tracking-[0.18em] disabled:opacity-40"
                >
                  {!campaign.is_open ? "Orders closed" : product.remaining === 0 ? "Sold out" : "Continue"}
                </button>
              </div>
              <p className="mt-2.5 text-[11px] text-foreground/40">{NO_PAYMENT_NOTE}</p>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ several products (older drives) */

function ProductCard({
  product,
  open,
  inCart,
  onAdd,
}: {
  product: CampaignProduct;
  open: boolean;
  inCart: number;
  onAdd: (option: string | null, quantity: number) => void;
}) {
  const [option, setOption] = useState<string | null>(product.options.length === 1 ? product.options[0] : null);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const needsOption = product.options.length > 0;
  const left = product.remaining == null ? Infinity : product.remaining - inCart;
  const soldOut = product.remaining === 0;
  const canAdd = open && !soldOut && left > 0 && (!needsOption || option) && qty <= left;

  const add = () => {
    if (!canAdd) return;
    onAdd(option, qty);
    setAdded(true);
    setQty(1);
    setTimeout(() => setAdded(false), 1400);
  };

  return (
    <article id={`item-${product.id}`} className="glass flex scroll-mt-28 flex-col rounded-[1.4rem] p-3">
      <Gallery product={product} />
      <div className="relative z-10 flex flex-1 flex-col px-1 pb-1 pt-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-serif text-lg font-bold leading-tight text-foreground">{product.name}</h3>
          <span className="shrink-0 font-serif text-lg font-bold text-gold">{peso(product.price)}</span>
        </div>
        {product.description ? <p className="mt-1.5 text-sm leading-relaxed text-foreground/60">{product.description}</p> : null}

        {needsOption ? (
          <fieldset className="mt-4">
            <legend className="font-mono text-[10px] uppercase tracking-[0.2em] text-foreground/50">
              {product.option_label}
              {!option ? <span className="text-gold/80"> · pick one</span> : null}
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {product.options.map((o) => (
                <button
                  key={o}
                  type="button"
                  aria-pressed={option === o}
                  onClick={() => setOption(o)}
                  className={`min-w-[2.75rem] rounded-full px-3.5 py-1.5 text-sm transition ${
                    option === o
                      ? "bg-gold text-[#140a0c] shadow-[0_0_14px_rgba(212,175,55,0.45)]"
                      : "bg-white/5 text-foreground/75 ring-1 ring-white/10 hover:ring-gold/50"
                  }`}
                >
                  {o}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}

        <div className="mt-auto flex items-center gap-3 pt-5">
          <Stepper label={product.name} value={qty} onChange={(n) => setQty(Math.max(1, n))} canIncrease={qty < Math.min(MAX_QTY, left)} />
          <button
            type="button"
            onClick={add}
            disabled={!canAdd}
            className="flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#8a1626] to-[#730e1b] text-sm font-semibold text-amber-50 shadow-[0_8px_22px_rgba(115,14,27,0.45)] ring-1 ring-gold/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {added ? (
              <>
                <Check className="h-4 w-4" /> Added
              </>
            ) : !open ? (
              "Orders closed"
            ) : soldOut || left <= 0 ? (
              "Sold out"
            ) : needsOption && !option ? (
              `Choose ${product.option_label?.toLowerCase()}`
            ) : (
              <>
                <ShoppingBag className="h-4 w-4" /> Add · {peso(product.price * qty)}
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}

function OrderPanel({
  campaign,
  cart,
  setCart,
  onClose,
}: {
  campaign: PublicCampaign;
  cart: CartLine[];
  setCart: SetCart;
  onClose?: () => void;
}) {
  const [step, setStep] = useState<"cart" | "details" | "done">("cart");
  const byId = useMemo(() => new Map(campaign.products.map((p) => [p.id, p])), [campaign.products]);
  const lines = cart.filter((l) => byId.has(l.productId));
  const total = lines.reduce((sum, l) => sum + byId.get(l.productId)!.price * l.quantity, 0);
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  const checkout = useCheckout(campaign.slug, lines, setCart, () => setStep("done"));

  const change = (l: CartLine, delta: number) =>
    setCart((prev) =>
      prev
        .map((x) => (lineKey(x) === lineKey(l) ? { ...x, quantity: Math.min(MAX_QTY, x.quantity + delta) } : x))
        .filter((x) => x.quantity > 0),
    );

  return (
    <div className="glass flex max-h-[inherit] flex-col rounded-[1.4rem]">
      <div className="relative z-10 flex items-center gap-2 border-b border-white/10 px-5 py-4">
        {step === "details" ? (
          <button type="button" aria-label="Back" onClick={() => setStep("cart")} className="-ml-1 text-foreground/60 hover:text-gold">
            <ChevronLeft className="h-5 w-5" />
          </button>
        ) : null}
        <h2 className="font-serif text-lg font-bold">{step === "done" ? "Order placed" : step === "details" ? "Your details" : "Your order"}</h2>
        {step === "cart" && count ? <span className="rounded-full bg-gold/15 px-2 py-0.5 font-mono text-xs text-gold">{count}</span> : null}
        {onClose ? (
          <button type="button" aria-label="Close" onClick={onClose} className="ml-auto text-foreground/60 hover:text-gold">
            <X className="h-5 w-5" />
          </button>
        ) : null}
      </div>

      <div className="relative z-10 min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {step === "done" && checkout.placed ? (
          <OrderPlaced placed={checkout.placed} onAgain={() => setStep("cart")} />
        ) : step === "details" ? (
          <CheckoutForm id="order-form" checkout={checkout} />
        ) : lines.length === 0 ? (
          <div className="grid place-items-center py-10 text-center">
            <ShoppingBag className="h-10 w-10 text-gold/40" />
            <p className="mt-3 text-sm text-foreground/55">Your order is empty. Pick an item to get started.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {lines.map((l) => {
              const p = byId.get(l.productId)!;
              const productQty = cart.filter((x) => x.productId === p.id).reduce((n, x) => n + x.quantity, 0);
              return (
                <li key={lineKey(l)} className="flex items-center gap-3">
                  <span
                    className="h-14 w-14 shrink-0 rounded-xl bg-black/40 bg-cover bg-center ring-1 ring-white/10"
                    style={p.image_urls[0] ? { backgroundImage: `url(${p.image_urls[0]})` } : undefined}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className="block text-xs text-foreground/50">
                      {l.option ? `${p.option_label}: ${l.option} · ` : ""}
                      {peso(p.price)}
                    </span>
                    <span className="mt-1.5 inline-flex items-center rounded-full bg-white/5 ring-1 ring-white/10">
                      <button type="button" aria-label="Less" className="grid h-7 w-7 place-items-center text-foreground/60 hover:text-gold" onClick={() => change(l, -1)}>
                        {l.quantity === 1 ? <Trash2 className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                      </button>
                      <span className="w-6 text-center text-xs tabular-nums">{l.quantity}</span>
                      <button
                        type="button"
                        aria-label="More"
                        className="grid h-7 w-7 place-items-center text-foreground/60 hover:text-gold disabled:opacity-30"
                        disabled={l.quantity >= MAX_QTY || (p.remaining != null && productQty >= p.remaining)}
                        onClick={() => change(l, 1)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums">{peso(p.price * l.quantity)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {step !== "done" ? (
        <div className="relative z-10 border-t border-white/10 px-5 py-4">
          <div className="mb-3 flex items-baseline justify-between">
            <span className="text-sm text-foreground/60">Total</span>
            <span className="font-serif text-2xl font-bold text-gold">{peso(total)}</span>
          </div>
          {step === "cart" ? (
            <button
              type="button"
              disabled={!lines.length || !campaign.is_open}
              onClick={() => setStep("details")}
              className="cta-primary w-full text-sm uppercase tracking-[0.18em] disabled:opacity-40"
            >
              {campaign.is_open ? "Continue" : "Orders closed"}
            </button>
          ) : (
            <button
              type="submit"
              form="order-form"
              disabled={checkout.sending}
              className="cta-primary w-full text-sm uppercase tracking-[0.18em] disabled:opacity-50"
            >
              {checkout.sending ? "Placing order…" : `Place order · ${peso(total)}`}
            </button>
          )}
          <p className="mt-2.5 text-center text-[11px] text-foreground/40">{NO_PAYMENT_NOTE}</p>
        </div>
      ) : null}
    </div>
  );
}

/** One card for single-product drives; product grid + order panel (bottom sheet on mobile) otherwise. */
export default function DriveStorefront({ campaign }: { campaign: PublicCampaign }) {
  const [cart, setCart] = useStoredCart(campaign.slug);
  const [sheet, setSheet] = useState(false);

  const byId = useMemo(() => new Map(campaign.products.map((p) => [p.id, p])), [campaign.products]);
  const count = cart.filter((l) => byId.has(l.productId)).reduce((n, l) => n + l.quantity, 0);
  const total = cart.reduce((sum, l) => sum + (byId.get(l.productId)?.price ?? 0) * l.quantity, 0);

  const add = (productId: number, option: string | null, quantity: number) =>
    setCart((prev) => {
      const key = lineKey({ productId, option });
      const existing = prev.find((l) => lineKey(l) === key);
      if (existing) return prev.map((l) => (l === existing ? { ...l, quantity: Math.min(MAX_QTY, l.quantity + quantity) } : l));
      return [...prev, { productId, option, quantity }];
    });

  useEffect(() => {
    document.body.style.overflow = sheet ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [sheet]);

  if (campaign.products.length === 1) {
    return <SingleProductOrder campaign={campaign} cart={cart} setCart={setCart} />;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <div className="grid gap-5 sm:grid-cols-2">
        {campaign.products.map((p) => (
          <ProductCard
            key={p.id}
            product={p}
            open={campaign.is_open}
            inCart={cart.filter((l) => l.productId === p.id).reduce((n, l) => n + l.quantity, 0)}
            onAdd={(option, quantity) => add(p.id, option, quantity)}
          />
        ))}
      </div>

      <aside className="sticky top-24 hidden max-h-[calc(100dvh-7rem)] lg:flex lg:flex-col">
        <OrderPanel campaign={campaign} cart={cart} setCart={setCart} />
      </aside>

      {/* Mobile: bottom bar + sheet */}
      <div className="fixed inset-x-0 bottom-0 z-40 p-3 lg:hidden">
        <button
          type="button"
          onClick={() => setSheet(true)}
          className="flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-[#8a1626] to-[#730e1b] px-4 py-3.5 text-left text-amber-50 shadow-[0_12px_32px_rgba(0,0,0,0.6)] ring-1 ring-gold/40"
        >
          <span className="relative">
            <ShoppingBag className="h-5 w-5" />
            {count ? (
              <span className="absolute -right-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-[#140a0c]">
                {count}
              </span>
            ) : null}
          </span>
          <span className="flex-1 text-sm font-semibold">{count ? "View your order" : "Your order"}</span>
          <span className="font-serif font-bold">{peso(total)}</span>
        </button>
      </div>
      <AnimatePresence>
        {sheet ? (
          <>
            <motion.button
              type="button"
              aria-label="Close order"
              className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSheet(false)}
            />
            <motion.div
              className="fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col p-2 lg:hidden"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
            >
              <OrderPanel campaign={campaign} cart={cart} setCart={setCart} onClose={() => setSheet(false)} />
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
