import { ArrowRight, CalendarClock } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import Eyebrow from '@/components/site/Eyebrow';
import { peso } from '@/components/site/fundraising/format';
import ShopGrid from '@/components/site/shop/ShopGrid';
import { shortDate } from '@/components/site/shop/shopItem';
import { loadActiveCampaigns } from '@/lib/campaigns';

/** Cached and refreshed in the background at most once a minute, like the other public pages. */
export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Chapter Shop',
  description: "Items from T. De Leon Chapter's fundraisers. Every purchase funds our service projects and activities.",
};

export default async function ShopPage() {
  const items = (await loadActiveCampaigns(24)).filter((c) => c.products.length > 0);
  const featured = items.find((c) => c.is_open && c.products[0].remaining !== 0) ?? items[0];
  const fp = featured?.products[0];
  const photo = fp?.image_urls[0] ?? featured?.image_urls[0];

  return (
    <main className="relative overflow-hidden pb-20 pt-28 md:pt-36">
      <div className="pointer-events-none absolute -left-40 top-10 h-96 w-96 rounded-full bg-maroon/30 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -right-40 top-[28rem] h-96 w-96 rounded-full bg-gold/10 blur-3xl" aria-hidden />

      <div className="home-container relative">
        <header className="reveal max-w-3xl">
          <Eyebrow>Support the chapter</Eyebrow>
          <h1 className="mt-4 font-serif text-4xl font-bold leading-[1.05] tracking-tight md:text-6xl">Chapter Shop</h1>
          <p className="mt-4 text-lg leading-relaxed text-foreground/65">
            Every purchase funds our chapter&apos;s service projects and activities.
          </p>
        </header>

        {featured && fp ? (
          <Link
            href={`/shop/${featured.slug}`}
            className="reveal group relative mt-10 grid overflow-hidden rounded-[2rem] bg-[linear-gradient(120deg,#730e1b_0%,#a3192c_45%,#d4af37_130%)] shadow-[0_30px_80px_-30px_rgba(163,25,44,0.8)] ring-1 ring-gold/30 sm:grid-cols-[1.2fr_1fr]"
          >
            <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-gold/25 blur-3xl" aria-hidden />
            <div className="relative flex flex-col justify-center gap-4 p-7 md:p-12">
              <p className="font-mono text-[0.65rem] uppercase tracking-[0.26em] text-amber-100/80">
                {featured.is_open ? 'Now open' : 'Coming soon'}
                {featured.name.trim().toLowerCase() !== fp.name.trim().toLowerCase() ? ` · ${featured.name}` : ''}
              </p>
              <h2 className="font-serif text-3xl font-bold leading-tight text-white md:text-5xl">{fp.name}</h2>
              <p className="inline-flex items-center gap-2 text-sm text-amber-50/80">
                <CalendarClock className="h-4 w-4" aria-hidden />
                {featured.is_open ? `Orders close ${shortDate(featured.end_date)}` : `Opens ${shortDate(featured.start_date)}`}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-2 rounded-full bg-black/80 px-6 py-3 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-gold transition group-hover:bg-black">
                  {featured.is_open ? 'Order now' : 'See details'} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" aria-hidden />
                </span>
                <span className="font-serif text-3xl font-bold text-white [text-shadow:0_2px_18px_rgba(0,0,0,0.35)]">{peso(fp.price)}</span>
              </div>
            </div>
            <div className="relative grid min-h-[220px] place-items-center p-6">
              <div className="absolute inset-8 rounded-full bg-black/20 blur-2xl" aria-hidden />
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- admin-uploaded product photo from storage
                <img
                  src={photo}
                  alt={fp.name}
                  className="relative max-h-[300px] w-auto object-contain drop-shadow-[0_24px_40px_rgba(0,0,0,0.5)] transition duration-500 group-hover:-translate-y-1 group-hover:scale-[1.03]"
                />
              ) : null}
            </div>
          </Link>
        ) : null}

        {items.length > 0 ? (
          <ShopGrid items={items} />
        ) : (
          <div className="reveal glass mt-12 rounded-3xl px-6 py-14 text-center">
            <p className="font-serif text-2xl font-bold">No items right now.</p>
            <p className="mt-2 text-foreground/60">Check back soon, or see what the chapter is up to.</p>
            <Link href="/events" className="mt-6 inline-flex items-center gap-2 text-gold hover:underline">
              See events <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
