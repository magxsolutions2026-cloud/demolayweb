'use client';

import { CalendarClock, MapPin } from 'lucide-react';
import { ConclaveRegisterButton } from '@/components/site/conclave/ConclaveRegisterButton';
import Countdown from '@/components/site/fundraising/Countdown';
import { peso } from '@/components/site/fundraising/format';
import { onlineRate, registerTarget } from '@/lib/conclaveTarget';
import type { OpenConclaveLink } from '@/lib/conclaves';
import ProductVitrine from './ProductVitrine';

const LEVEL_LABEL: Record<OpenConclaveLink['level'], string> = {
  national: 'National Conclave',
  luzon_jurisdictional: 'Luzon Jurisdictional Conclave',
  region_ii: 'Region II Conclave',
};

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const fmt = (ymd: string) => dateFmt.format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`));

/**
 * One hosted conclave, the fundraiser card mirrored: details and the Register button on the left,
 * the framed poster on the right (on top on phones).
 */
export default function ConclaveSlide({ conclave: c }: { conclave: OpenConclaveLink }) {
  // Online sign-up is the early bird; once its date passes, only walk-in at the venue remains.
  const rate = onlineRate(c);
  const onlineOver = c.online_closed;
  const photos = c.image_urls.length ? c.image_urls : ['/logo.png'];
  const dates = c.end_date !== c.start_date ? `${fmt(c.start_date)} – ${fmt(c.end_date)}` : fmt(c.start_date);
  const status = c.registration_open ? (rate.kind === 'early_bird' ? 'Early bird open' : 'Registration open') : onlineOver ? 'Walk-in only' : 'Opens soon';
  const fee = onlineOver ? c.walk_in_fee : rate.fee;

  return (
    <article className="showcase-panel grid overflow-hidden md:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)]">
      <div className="relative md:order-2">
        <ProductVitrine photos={photos} name={c.name} status={status} live={c.registration_open} soldOut={false} />
      </div>

      <div className="relative flex flex-col p-6 md:order-1 md:p-10">
        <p className="font-mono text-[0.65rem] uppercase tracking-[0.26em] text-gold/80">{LEVEL_LABEL[c.level]} · Hosted by our chapter</p>
        <h3 className="mt-3 font-serif text-3xl font-bold leading-tight text-foreground md:text-[2.6rem]">{c.name}</h3>

        <div className="mt-4 flex items-end gap-3">
          <p className="font-serif text-4xl font-bold leading-none text-gold [text-shadow:0_0_24px_rgba(212,175,55,0.35)] md:text-5xl">{peso(fee)}</p>
          <p className="pb-1 font-mono text-[0.6rem] uppercase leading-tight tracking-[0.2em] text-foreground/45">
            {onlineOver ? (
              <>
                Walk-in
                <br />
                at the venue
              </>
            ) : rate.kind === 'early_bird' ? (
              <>
                Early bird
                <br />
                {c.early_bird_until ? `until ${fmt(c.early_bird_until)}` : 'online sign-up'}
              </>
            ) : (
              <>
                Regular
                <br />
                per delegate
              </>
            )}
          </p>
        </div>
        {onlineOver ? (
          c.early_bird_fee !== c.walk_in_fee ? (
            // Online early bird is over: keep its price visible, crossed out, so the walk-in price stays the clear one.
            <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-xs text-foreground/50">
              <span className="font-serif text-base font-semibold text-foreground/40 line-through decoration-gold/60">{peso(c.early_bird_fee)}</span>
              <span>Online early bird · ended {fmt(c.early_bird_until ?? '')}</span>
            </p>
          ) : null
        ) : rate.kind === 'early_bird' ? (
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-foreground/50">
            {c.walk_in_fee !== c.early_bird_fee ? <span>Walk-in at the venue: {peso(c.walk_in_fee)} per delegate{c.early_bird_until ? ' ·' : ''}</span> : null}
            {c.early_bird_until ? <Countdown endDate={c.early_bird_until} className="text-gold/80" /> : null}
          </p>
        ) : null}

        <div className="showcase-divider mt-6" aria-hidden />

        {c.venue ? (
          <p className="mt-5 flex">
            <span className="event-chip text-xs text-foreground/70">
              <MapPin className="h-3.5 w-3.5 text-gold/80" aria-hidden />
              {c.venue}
            </span>
          </p>
        ) : null}
        {c.notes ? <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-foreground/65">{c.notes}</p> : null}

        {c.registration_open ? (
          <div className="mt-6">
            <ConclaveRegisterButton target={registerTarget(c)} />
          </div>
        ) : onlineOver ? (
          <p className="mt-6 text-sm text-foreground/60">Online registration is closed. Walk-in delegates can still register and pay at the venue.</p>
        ) : (
          <p className="mt-6 text-sm text-foreground/60">Online registration opens soon. Watch this page.</p>
        )}

        <div className="mt-auto pt-8">
          <div className="rounded-2xl border border-white/[0.07] bg-black/30 p-4 md:p-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="font-mono text-[0.6rem] uppercase tracking-[0.22em] text-foreground/45">Registered</p>
                <p className="mt-1 font-serif text-2xl font-bold text-foreground">
                  {c.chapters} <span className="font-sans text-sm font-normal text-foreground/55">chapter{c.chapters === 1 ? '' : 's'}</span>
                </p>
              </div>
            </div>
            <div className="mt-4 border-t border-white/[0.06] pt-4">
              <p className="inline-flex items-center gap-2 text-sm text-foreground/60">
                <CalendarClock className="h-4 w-4 text-gold/80" aria-hidden />
                {dates}
              </p>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
