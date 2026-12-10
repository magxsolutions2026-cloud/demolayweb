'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ChapterInput } from '@/components/ChapterInput';
import { ConclaveRoleField, type ConclaveRole } from '@/components/ConclaveRoleField';

type PaymentMethod = { label: string; account_name: string | null; account_number: string | null; qr_url: string | null };

const fieldClass =
  'w-full rounded-xl bg-black/40 px-3.5 py-2.5 text-sm text-foreground ring-1 ring-white/10 outline-none transition placeholder:text-foreground/30 focus:ring-gold/60';
const labelClass = 'grid gap-1.5 text-xs uppercase tracking-[0.14em] text-foreground/55';
const peso = (n: number) => `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

let seq = 0;
const newRow = () => ({ key: (seq += 1), full_name: '', role: 'delegate' as ConclaveRole, role_other: '' });

/** Public chapter sign-up: contact, delegate list, then payment details and proof upload. */
export function ConclaveSignup({
  slug,
  fee,
  kindLabel,
  paymentMethods,
  bare,
  onDone,
}: {
  slug: string;
  fee: number;
  kindLabel: string;
  paymentMethods: PaymentMethod[];
  /** Inside the popup: no card frame of its own. */
  bare?: boolean;
  /** Shown as a Done button once the registration is finished. */
  onDone?: () => void;
}) {
  const frame = bare ? '' : 'glass mt-8 rounded-3xl p-6 md:p-8';
  const [info, setInfo] = useState({ chapter_name: '', contact_name: '', email: '', phone: '', website: '' });
  const [rows, setRows] = useState([newRow()]);
  // "chapter" registers a group; "individual" signs up one person, who joins their chapter's record.
  const [mode, setMode] = useState<'chapter' | 'individual'>('chapter');
  const [me, setMe] = useState({ role: 'delegate' as ConclaveRole, role_other: '' });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ referenceCode: string; total: number; emailed: boolean; merged: boolean } | null>(null);
  const [proof, setProof] = useState({ payment_ref: '', file: null as File | null, sending: false, sent: false, error: '' });

  const individual = mode === 'individual';
  const named = individual ? [{ key: 0, full_name: info.contact_name, ...me }] : rows.filter((r) => r.full_name.trim());
  const total = named.length * fee;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!individual && named.length === 0) return setError('Add at least one delegate.');
    setSending(true);
    try {
      const res = await fetch(`/api/conclaves/${slug}/registrations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          individual
            ? { ...info, mode, role: me.role, role_other: me.role_other }
            : { ...info, mode, delegates: named.map(({ full_name, role, role_other }) => ({ full_name, role, role_other })) },
        ),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not register. Please try again.');
      setDone({ referenceCode: data.referenceCode, total: Number(data.total ?? total), emailed: !!data.emailed, merged: !!data.merged });
      if (!bare) window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register.');
    } finally {
      setSending(false);
    }
  };

  const sendProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!done) return;
    setProof((p) => ({ ...p, sending: true, error: '' }));
    try {
      const body = new FormData();
      body.append('reference_code', done.referenceCode);
      body.append('email', info.email);
      body.append('payment_ref', proof.payment_ref);
      if (proof.file) body.append('file', proof.file);
      const res = await fetch(`/api/conclaves/${slug}/payment-proof`, { method: 'POST', body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not send the proof.');
      setProof((p) => ({ ...p, sending: false, sent: true }));
    } catch (err) {
      setProof((p) => ({ ...p, sending: false, error: err instanceof Error ? err.message : 'Could not send the proof.' }));
    }
  };

  if (done) {
    return (
      <div className={frame}>
        <p className="font-mono text-[0.65rem] uppercase tracking-[0.24em] text-gold/80">Registration received</p>
        <p className="mt-2 font-serif text-2xl font-bold">{info.chapter_name}</p>
        <p className="mt-1 text-foreground/70">
          {individual ? info.contact_name : `${named.length} delegate${named.length === 1 ? '' : 's'}`} · {kindLabel} · <b>{peso(done.total)}</b>
        </p>
        {individual ? (
          <p className="mt-3 rounded-2xl bg-gold/10 p-3 text-sm text-foreground/80 ring-1 ring-gold/25">
            {done.merged
              ? `You were added to your chapter's registration. Your chapter shares this reference code; pay your own fee or coordinate with your chapter.`
              : `You're the first from your chapter. Others from ${info.chapter_name} who sign up individually join this same registration.`}
          </p>
        ) : null}
        <p className="mt-5 text-xs uppercase tracking-[0.18em] text-foreground/55">Your reference code</p>
        <p className="mt-1 font-mono text-3xl font-bold tracking-[0.12em] text-gold">{done.referenceCode}</p>
        <p className="mt-2 text-sm text-foreground/60">
          {done.emailed ? `We emailed a copy to ${info.email}.` : 'Save this code; you will need it at the registration desk.'}
        </p>

        {paymentMethods.length ? (
          <>
            <p className="mt-8 text-xs uppercase tracking-[0.18em] text-foreground/55">Pay {peso(done.total)} to</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {paymentMethods.map((m, i) => (
                <div key={i} className="rounded-2xl bg-black/30 p-4 ring-1 ring-white/10">
                  <p className="font-semibold">{m.label}</p>
                  {m.qr_url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- admin-uploaded QR from storage
                    <img src={m.qr_url} alt={`${m.label} QR code`} className="mt-3 aspect-square w-full max-w-[220px] rounded-xl bg-white object-contain p-2" />
                  ) : null}
                  {m.account_name ? <p className="mt-2 text-sm">{m.account_name}</p> : null}
                  {m.account_number ? <p className="font-mono text-sm text-gold">{m.account_number}</p> : null}
                </div>
              ))}
            </div>
          </>
        ) : null}

        {proof.sent ? (
          <p className="mt-8 rounded-2xl bg-emerald-500/10 p-4 text-sm text-emerald-200 ring-1 ring-emerald-400/30">
            Proof sent. The host chapter will confirm your payment by email.
          </p>
        ) : (
          <form onSubmit={sendProof} className="mt-8 grid gap-4">
            <p className="text-xs uppercase tracking-[0.18em] text-foreground/55">After paying, send your proof</p>
            <label className={labelClass}>
              Payment reference number
              <input className={fieldClass} value={proof.payment_ref} onChange={(e) => setProof((p) => ({ ...p, payment_ref: e.target.value }))} />
            </label>
            <label className={labelClass}>
              Receipt screenshot
              <input type="file" accept="image/*" className={fieldClass} onChange={(e) => setProof((p) => ({ ...p, file: e.target.files?.[0] ?? null }))} />
            </label>
            {proof.error ? <p className="text-sm text-rose-300">{proof.error}</p> : null}
            <button type="submit" disabled={proof.sending || (!proof.payment_ref.trim() && !proof.file)} className="cta-primary btn-shine text-sm uppercase tracking-[0.18em] disabled:opacity-40 sm:w-fit">
              {proof.sending ? 'Sending…' : 'Send proof of payment'}
            </button>
          </form>
        )}
        {onDone ? (
          <button type="button" onClick={onDone} className="mt-6 w-full rounded-xl py-2.5 text-sm text-foreground/70 ring-1 ring-white/15 hover:text-gold">
            Done
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className={`${frame} grid gap-5`}>
      <p className="font-mono text-[0.65rem] uppercase tracking-[0.24em] text-gold/80">Register · {kindLabel} rate</p>
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-black/30 p-1 ring-1 ring-white/10" role="radiogroup" aria-label="Who is registering">
        {(
          [
            ['chapter', 'Whole chapter', 'List all your delegates'],
            ['individual', 'Just me', 'Joins your chapter’s record'],
          ] as const
        ).map(([value, label, hint]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            onClick={() => setMode(value)}
            className={`rounded-xl px-3 py-2.5 text-left transition ${mode === value ? 'bg-gold/15 ring-1 ring-gold/50' : 'hover:bg-white/5'}`}
          >
            <span className="block text-sm font-semibold">{label}</span>
            <span className="block text-xs text-foreground/55">{hint}</span>
          </button>
        ))}
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden value={info.website} onChange={(e) => setInfo({ ...info, website: e.target.value })} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={`${labelClass} sm:col-span-2`}>
          Chapter *
          <ChapterInput className={fieldClass} required value={info.chapter_name} onChange={(chapter_name) => setInfo({ ...info, chapter_name })} />
        </label>
        <label className={labelClass}>
          {individual ? 'Your full name *' : 'Contact person *'}
          <input required autoComplete="name" className={fieldClass} value={info.contact_name} onChange={(e) => setInfo({ ...info, contact_name: e.target.value })} />
        </label>
        <label className={labelClass}>
          Email *
          <input required type="email" autoComplete="email" className={fieldClass} value={info.email} onChange={(e) => setInfo({ ...info, email: e.target.value })} />
        </label>
        <label className={labelClass}>
          Mobile number
          <input type="tel" autoComplete="tel" placeholder="09xx xxx xxxx" className={fieldClass} value={info.phone} onChange={(e) => setInfo({ ...info, phone: e.target.value })} />
        </label>
      </div>

      {individual ? (
        <label className={labelClass}>
          Your role *
          <ConclaveRoleField className={fieldClass} role={me.role} other={me.role_other} onChange={(role, role_other) => setMe({ role, role_other })} />
        </label>
      ) : (
      <div className="grid gap-2">
        <p className="text-xs uppercase tracking-[0.14em] text-foreground/55">Delegates *</p>
        {rows.map((r, i) => (
          <div key={r.key} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_140px_auto]">
            <input
              aria-label={`Delegate ${i + 1} full name`}
              placeholder={`Delegate ${i + 1} full name`}
              className={fieldClass}
              value={r.full_name}
              onChange={(e) => setRows((list) => list.map((x) => (x.key === r.key ? { ...x, full_name: e.target.value } : x)))}
            />
            <span className="max-sm:hidden">
              <ConclaveRoleField
                className={fieldClass}
                role={r.role}
                other={r.role_other}
                onChange={(role, role_other) => setRows((list) => list.map((x) => (x.key === r.key ? { ...x, role, role_other } : x)))}
              />
            </span>
            <button
              type="button"
              aria-label="Remove delegate"
              disabled={rows.length === 1}
              className="grid h-11 w-11 place-items-center rounded-xl text-foreground/60 ring-1 ring-white/10 hover:text-rose-300 disabled:opacity-30"
              onClick={() => setRows((list) => list.filter((x) => x.key !== r.key))}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-gold/30 py-2.5 text-sm text-gold/80 transition hover:border-gold/60 hover:bg-gold/[0.05]"
          onClick={() => setRows((list) => [...list, newRow()])}
        >
          <Plus className="h-4 w-4" /> Add delegate
        </button>
      </div>
      )}

      {error ? <p className="text-sm text-rose-300">{error}</p> : null}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-foreground/70">
          {named.length} × {peso(fee)} = <b className="text-foreground">{peso(total)}</b>
        </p>
        <button type="submit" disabled={sending} className="cta-primary btn-shine min-w-[12rem] text-sm uppercase tracking-[0.18em] disabled:opacity-40">
          {sending ? 'Registering…' : individual ? 'Register me' : 'Register chapter'}
        </button>
      </div>
    </form>
  );
}
