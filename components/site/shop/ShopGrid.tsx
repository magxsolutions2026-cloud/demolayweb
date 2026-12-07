'use client';

import Link from 'next/link';
import { useState } from 'react';
import { peso } from '@/components/site/fundraising/format';
import type { PublicCampaign } from '@/lib/campaigns';

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const shortDate = (ymd: string) => dateFmt.format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`));

type Filter = 'all' | 'open' | 'soon';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open now' },
  { id: 'soon', label: 'Coming soon' },
];

/** Status line for an item: what a buyer most needs to know at a glance. */
export function itemStatus(c: PublicCampaign): { text: string; tone: 'live' | 'soon' | 'out' | 'low' } {
  const p = c.products[0];
  if (p.remaining === 0) return { text: 'Sold out', tone: 'out' };
  if (!c.is_open) return { text: `Opens ${shortDate(c.start_date)}`, tone: 'soon' };
  if (p.remaining != null && p.remaining <= 10) return { text: `Only ${p.remaining} left`, tone: 'low' };
  return { text: 'Taking orders', tone: 'live' };
}

const TONE: Record<ReturnType<typeof itemStatus>['tone'], string> = {
  live: 'bg-emerald-400/15 text-emerald-300 ring-emerald-300/30',
  low: 'bg-amber-400/15 text-amber-300 ring-amber-300/30',
  soon: 'bg-gold/15 text-gold ring-gold/30',
  out: 'bg-white/10 text-foreground/60 ring-white/15',
};

/** Status chips and the item grid. One card per fundraiser item. */
export default function ShopGrid({ items }: { items: PublicCampaign[] }) {
  const [filter, setFilter] = useState<Filter>('all');
  const open = items.filter((c) => c.is_open);
  const soon = items.filter((c) => !c.is_open);
  const shown = filter === 'open' ? open : filter === 'soon' ? soon : items;
  const showChips = open.length > 0 && soon.length > 0;

  return (
    <section aria-labelledby="shop-items" className="mt-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 id="shop-items" className="font-serif text-2xl font-bold md:text-3xl">
          All items
        </h2>
        {showChips ? (
          <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Filter items">
            {FILTERS.map((f) => {
              const count = f.id === 'open' ? open.length : f.id === 'soon' ? soon.length : items.length;
              const on = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFilter(f.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 font-mono text-[0.68rem] uppercase tracking-[0.18em] ring-1 transition ${
                    on
                      ? 'bg-gradient-to-r from-gold to-amber-500 text-black ring-gold shadow-[0_6px_20px_-6px_rgba(212,175,55,0.7)]'
                      : 'bg-black/30 text-foreground/70 ring-gold/25 hover:text-foreground'
                  }`}
                >
                  {f.label}
                  <span className={`rounded-full px-1.5 text-[0.6rem] ${on ? 'bg-black/20' : 'bg-white/10'}`}>{count}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
        {shown.map((c) => {
          const p = c.products[0];
          const status = itemStatus(c);
          const photo = p.image_urls[0] ?? c.image_urls[0];
          return (
            <li key={c.id}>
              <Link
                href={`/shop/${c.slug}`}
                className="group flex h-full flex-col overflow-hidden rounded-3xl bg-white/[0.03] ring-1 ring-white/[0.08] transition duration-300 hover:-translate-y-1 hover:ring-gold/40 hover:shadow-[0_20px_50px_-24px_rgba(212,175,55,0.45)]"
              >
                <div className="relative aspect-square overflow-hidden bg-[radial-gradient(circle_at_50%_35%,rgba(212,175,55,0.14),rgba(115,14,27,0.18)_60%,transparent)]">
                  {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- admin-uploaded product photo from storage
                    <img
                      src={photo}
                      alt={p.name}
                      loading="lazy"
                      className={`h-full w-full object-contain p-4 transition duration-500 group-hover:scale-105 ${status.tone === 'out' ? 'opacity-50 grayscale' : ''}`}
                    />
                  ) : (
                    <div className="grid h-full place-items-center font-serif text-4xl text-gold/40">{p.name.charAt(0)}</div>
                  )}
                  <span className={`absolute left-3 top-3 rounded-full px-2.5 py-1 font-mono text-[0.58rem] uppercase tracking-[0.14em] ring-1 ${TONE[status.tone]}`}>
                    {status.text}
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-1 p-4">
                  <p className="truncate font-mono text-[0.6rem] uppercase tracking-[0.18em] text-gold/70">{c.name}</p>
                  <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground md:text-base">{p.name}</h3>
                  <p className="mt-auto pt-2 font-serif text-lg font-bold text-gold md:text-xl">{peso(p.price)}</p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
