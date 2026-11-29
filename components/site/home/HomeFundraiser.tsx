import Link from 'next/link';
import { ArrowUpRight, CalendarClock, ShoppingBag } from 'lucide-react';
import Countdown from '@/components/site/fundraising/Countdown';
import ProductTile from '@/components/site/fundraising/ProductTile';
import ProgressBar from '@/components/site/fundraising/ProgressBar';
import type { PublicCampaign } from '@/lib/campaigns';
import SectionHeading from './SectionHeading';

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const fmt = (ymd: string) => dateFmt.format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`));

/** Fundraising showcase: the featured drive with its products, plus any other live drives. Hidden when nothing is on sale. */
export default function HomeFundraiser({ campaigns }: { campaigns: PublicCampaign[] }) {
  const [featured, ...others] = campaigns;
  if (!featured) return null;

  const href = `/fundraising/${featured.slug}`;
  const banner = featured.image_urls[0];
  const shown = featured.products.slice(0, 4);
  const single = featured.products.length === 1 ? featured.products[0] : null;

  return (
    <section id="shop" className="home-section scroll-mt-24" aria-labelledby="shop-heading">
      <div className="home-container">
        <div className="reveal flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <SectionHeading
            id="shop-heading"
            eyebrow="Support the chapter"
            title="Fundraiser now open."
            subtitle="Every purchase funds our chapter's service projects and activities."
          />
          <Link href={href} className="inline-flex items-center gap-1.5 text-sm text-gold transition hover:text-amber-200">
            {single ? 'View item' : 'See all items'} <ArrowUpRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)]">
          <article className="reveal glass relative flex flex-col overflow-hidden rounded-[var(--frame-radius,1.5rem)]">
            {banner ? (
              <div className="relative aspect-[16/9] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={banner} alt="" className="h-full w-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-[#0a0a0a]/30 to-transparent" />
              </div>
            ) : (
              <div className="h-24 bg-[radial-gradient(circle_at_20%_0%,rgba(115,14,27,0.55),transparent_70%)]" />
            )}
            <div className={`relative z-10 flex flex-1 flex-col p-6 md:p-8 ${banner ? '-mt-16' : ''}`}>
              <p className="inline-flex w-fit items-center gap-2 rounded-full border border-gold/30 bg-black/50 px-3 py-1 font-mono text-[0.65rem] uppercase tracking-[0.22em] text-gold backdrop-blur">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" aria-hidden />
                {featured.is_open ? 'Taking orders' : `Opens ${fmt(featured.start_date)}`}
              </p>
              <h3 className="mt-4 font-serif text-2xl font-bold leading-tight text-foreground md:text-3xl">{featured.name}</h3>
              {featured.summary ? <p className="mt-3 text-sm leading-relaxed text-foreground/65">{featured.summary}</p> : null}

              <div className="mt-6">
                <ProgressBar raised={featured.raised} goal={featured.goal_amount} />
              </div>

              <ul className="mt-6 grid grid-cols-2 gap-3 text-sm">
                <li className="rounded-2xl border border-white/10 bg-black/30 p-3">
                  <ShoppingBag className="h-4 w-4 text-gold/80" aria-hidden />
                  {single ? (
                    <>
                      <span className="mt-2 block font-serif text-lg font-bold text-foreground">
                        ₱{single.price.toLocaleString('en-PH', { maximumFractionDigits: 2 })}
                      </span>
                      <span className="block truncate text-xs text-foreground/50">{single.name}</span>
                    </>
                  ) : (
                    <>
                      <span className="mt-2 block font-serif text-lg font-bold text-foreground">{featured.products.length}</span>
                      <span className="text-xs text-foreground/50">items to choose from</span>
                    </>
                  )}
                </li>
                <li className="rounded-2xl border border-white/10 bg-black/30 p-3">
                  <CalendarClock className="h-4 w-4 text-gold/80" aria-hidden />
                  <span className="mt-2 block font-serif text-lg font-bold text-foreground">
                    {featured.is_open ? <Countdown endDate={featured.end_date} /> : fmt(featured.start_date)}
                  </span>
                  <span className="text-xs text-foreground/50">Orders close {fmt(featured.end_date)}</span>
                </li>
              </ul>

              <div className="mt-auto flex flex-wrap gap-3 pt-8">
                <Link href={href} className="cta-primary btn-shine text-sm uppercase tracking-[0.18em]">
                  {featured.is_open ? 'Order now' : 'Preview items'}
                </Link>
              </div>
            </div>
          </article>

          <div className={`grid content-start gap-4 ${single ? 'w-full max-w-md grid-cols-1 justify-self-center lg:self-center' : 'grid-cols-2'}`}>
            {shown.map((product) => (
              <ProductTile key={product.id} product={product} href={`${href}#item-${product.id}`} />
            ))}
            {featured.products.length > shown.length ? (
              <Link
                href={href}
                className="reveal col-span-2 flex items-center justify-center gap-2 rounded-2xl border border-dashed border-gold/30 py-4 text-sm text-gold/85 transition hover:border-gold/60 hover:bg-gold/5"
              >
                +{featured.products.length - shown.length} more item{featured.products.length - shown.length === 1 ? '' : 's'}
                <ArrowUpRight className="h-4 w-4" aria-hidden />
              </Link>
            ) : null}
          </div>
        </div>

        {others.length ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((c) => (
              <Link
                key={c.id}
                href={`/fundraising/${c.slug}`}
                className="reveal glass glass-card-lift flex items-center gap-4 rounded-2xl p-4"
              >
                <span
                  className="h-16 w-16 shrink-0 rounded-xl bg-black/40 bg-cover bg-center"
                  style={{ backgroundImage: `url(${c.image_urls[0] || c.products[0]?.image_urls[0] || '/logo.png'})` }}
                />
                <span className="relative z-10 min-w-0">
                  <span className="block truncate font-serif font-bold text-foreground">{c.name}</span>
                  <span className="block text-xs text-foreground/55">
                    {c.products.length} items · closes {fmt(c.end_date)}
                  </span>
                </span>
                <ArrowUpRight className="relative z-10 ml-auto h-4 w-4 shrink-0 text-gold" aria-hidden />
              </Link>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
