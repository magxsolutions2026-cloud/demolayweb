'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { CalendarClock, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import Countdown from '@/components/site/fundraising/Countdown';
import OrderStats from '@/components/site/fundraising/OrderStats';
import { peso } from '@/components/site/fundraising/format';
import QuickOrder from '@/components/site/fundraising/QuickOrder';
import type { PublicCampaign } from '@/lib/campaigns';
import ProductVitrine from './ProductVitrine';

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const fmt = (ymd: string) => dateFmt.format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`));
const pad = (n: number) => String(n).padStart(2, '0');

/** One drive: framed product case on the left, spec sheet with ordering and goal tracker on the right. */
export function DriveSlide({ campaign }: { campaign: PublicCampaign }) {
  const product = campaign.products[0];
  const soldOut = product.remaining === 0;
  const status = soldOut ? 'Sold out' : campaign.is_open ? 'Taking orders' : `Opens ${fmt(campaign.start_date)}`;

  return (
    <article
      id={`drive-${campaign.slug}`}
      className="showcase-panel grid overflow-hidden md:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)]"
    >
      <div className="relative">
        <ProductVitrine photos={product.image_urls} name={product.name} status={status} live={campaign.is_open && !soldOut} soldOut={soldOut} />
      </div>

      <div className="relative flex flex-col p-6 md:p-10">
        {campaign.name.trim().toLowerCase() !== product.name.trim().toLowerCase() ? (
          <p className="font-mono text-[0.65rem] uppercase tracking-[0.26em] text-gold/80">{campaign.name}</p>
        ) : null}
        <h3 className="mt-3 font-serif text-3xl font-bold leading-tight text-foreground md:text-[2.6rem]">{product.name}</h3>

        <div className="mt-4 flex items-end gap-3">
          <p className="font-serif text-4xl font-bold leading-none text-gold [text-shadow:0_0_24px_rgba(212,175,55,0.35)] md:text-5xl">
            {peso(product.price)}
          </p>
          <p className="pb-1 font-mono text-[0.6rem] uppercase leading-tight tracking-[0.2em] text-foreground/45">
            PHP
            <br />
            per piece
          </p>
        </div>

        <div className="showcase-divider mt-6" aria-hidden />

        {product.description || campaign.summary ? (
          <p className="mt-5 text-sm leading-relaxed text-foreground/65">{product.description || campaign.summary}</p>
        ) : null}

        <QuickOrder campaign={campaign} product={product} />

        <div className="mt-auto pt-8">
          <div className="rounded-2xl border border-white/[0.07] bg-black/30 p-4 md:p-5">
            <OrderStats sold={product.sold} stock={product.stock_limit} />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
              <p className="inline-flex items-center gap-2 text-sm text-foreground/60">
                <CalendarClock className="h-4 w-4 text-gold/80" aria-hidden /> Orders close {fmt(campaign.end_date)}
              </p>
              {campaign.is_open ? <Countdown endDate={campaign.end_date} variant="blocks" /> : null}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

/**
 * Drive carousel: one drive at a time. Slides share one grid cell so the height never jumps and each
 * slide keeps its order form state. Arrows, keys (← →) and the drive tabs switch drives; no autoplay.
 */
export default function DriveShowcase({ drives }: { drives: PublicCampaign[] }) {
  const [index, setIndex] = useState(0);
  const reduce = useReducedMotion();
  const count = drives.length;
  const go = (next: number) => setIndex(((next % count) + count) % count);

  if (count === 1) return <DriveSlide campaign={drives[0]} />;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Fundraisers"
      onKeyDown={(e) => {
        const tag = (e.target as HTMLElement).tagName;
        if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
        if (e.key === 'ArrowRight') go(index + 1);
        if (e.key === 'ArrowLeft') go(index - 1);
      }}
    >
      {/* Index, drive tabs and arrows */}
      <div className="mb-5 flex items-center gap-4">
        <p className="shrink-0 font-mono text-sm tracking-[0.2em] text-foreground/60" aria-live="polite">
          <span className="text-2xl font-bold text-gold">{pad(index + 1)}</span> / {pad(count)}
        </p>
        <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Choose a fundraiser">
          {drives.map((d, i) => (
            <button
              key={d.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              onClick={() => go(i)}
              className={`group/tab relative shrink-0 px-1 pb-2 pt-1 text-left font-mono text-[0.65rem] uppercase tracking-[0.2em] transition ${
                i === index ? 'text-gold' : 'text-foreground/45 hover:text-foreground/80'
              }`}
            >
              {d.products[0]?.name ?? d.name}
              <span
                className={`absolute inset-x-1 bottom-0 h-[2px] origin-left transition-transform duration-500 ${
                  i === index ? 'scale-x-100 bg-gold shadow-[0_0_8px_rgba(212,175,55,0.7)]' : 'scale-x-100 bg-white/10'
                }`}
                aria-hidden
              />
            </button>
          ))}
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" className="cta-ghost h-10 w-12 !p-0" onClick={() => go(index - 1)} aria-label="Previous fundraiser">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button type="button" className="cta-ghost h-10 w-12 !p-0" onClick={() => go(index + 1)} aria-label="Next fundraiser">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid">
        {drives.map((d, i) => {
          const offset = i - index;
          const active = offset === 0;
          return (
            <motion.div
              key={d.id}
              className="[grid-area:1/1]"
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              aria-hidden={!active}
              inert={!active}
              initial={false}
              animate={{ opacity: active ? 1 : 0, x: reduce ? 0 : `${Math.sign(offset) * 6}%`, scale: active || reduce ? 1 : 0.97 }}
              transition={{ duration: reduce ? 0 : 0.55, ease: [0.22, 1, 0.36, 1] }}
              style={{ pointerEvents: active ? 'auto' : 'none', zIndex: active ? 1 : 0 }}
            >
              <DriveSlide campaign={d} />
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
