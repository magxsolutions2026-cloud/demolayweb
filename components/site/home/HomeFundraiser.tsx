import Link from 'next/link';
import { ArrowUpRight, CalendarClock, Package } from 'lucide-react';
import Countdown from '@/components/site/fundraising/Countdown';
import ProgressBar from '@/components/site/fundraising/ProgressBar';
import { StockBadge, peso } from '@/components/site/fundraising/ProductTile';
import type { PublicCampaign } from '@/lib/campaigns';
import SectionHeading from './SectionHeading';

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const fmt = (ymd: string) => dateFmt.format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`));

/** Fundraising showcase: one card per drive — product photo on one side, details and order button on the other. */
export default function HomeFundraiser({ campaigns }: { campaigns: PublicCampaign[] }) {
  const [featured, ...others] = campaigns;
  const product = featured?.products[0];
  if (!featured || !product) return null;

  const href = `/fundraising/${featured.slug}`;
  const [photo, hoverPhoto] = product.image_urls;

  return (
    <section id="shop" className="home-section scroll-mt-24" aria-labelledby="shop-heading">
      <div className="home-container">
        <div className="reveal">
          <SectionHeading
            id="shop-heading"
            eyebrow="Support the chapter"
            title="Fundraiser now open."
            subtitle="Every purchase funds our chapter's service projects and activities."
          />
        </div>

        <article className="reveal glass mt-12 grid overflow-hidden rounded-[var(--frame-radius,1.5rem)] md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <Link href={href} className="group relative z-10 block aspect-square overflow-hidden bg-black/40 md:aspect-auto md:min-h-[460px]">
            {photo ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo}
                  alt={product.name}
                  className={`absolute inset-0 h-full w-full object-cover transition duration-700 ease-out group-hover:scale-105 ${hoverPhoto ? 'group-hover:opacity-0' : ''}`}
                />
                {hoverPhoto ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={hoverPhoto}
                    alt=""
                    className="absolute inset-0 h-full w-full scale-105 object-cover opacity-0 transition duration-700 ease-out group-hover:scale-100 group-hover:opacity-100"
                  />
                ) : null}
              </>
            ) : (
              <span className="grid h-full place-items-center bg-[radial-gradient(circle_at_30%_20%,rgba(212,175,55,0.18),transparent_60%)]">
                <Package className="h-14 w-14 text-gold/50" aria-hidden />
              </span>
            )}
            <span className="absolute left-4 top-4">
              <StockBadge product={product} />
            </span>
          </Link>

          <div className="relative z-10 flex flex-col p-6 md:p-10">
            <p className="inline-flex w-fit items-center gap-2 rounded-full border border-gold/30 bg-black/40 px-3 py-1 font-mono text-[0.65rem] uppercase tracking-[0.22em] text-gold">
              <span className={`h-1.5 w-1.5 rounded-full ${featured.is_open ? 'animate-pulse bg-emerald-400' : 'bg-foreground/40'}`} aria-hidden />
              {featured.is_open ? 'Taking orders' : `Opens ${fmt(featured.start_date)}`}
            </p>

            <p className="mt-5 font-mono text-[0.7rem] uppercase tracking-[0.2em] text-foreground/45">{featured.name}</p>
            <h3 className="mt-2 font-serif text-3xl font-bold leading-tight text-foreground md:text-4xl">{product.name}</h3>
            <p className="mt-3 font-serif text-3xl font-bold text-gold">{peso(product.price)}</p>

            {product.description || featured.summary ? (
              <p className="mt-4 text-sm leading-relaxed text-foreground/65">{product.description || featured.summary}</p>
            ) : null}

            {product.options.length ? (
              <div className="mt-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-foreground/45">{product.option_label}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {product.options.map((o) => (
                    <span key={o} className="min-w-[2.5rem] rounded-full bg-white/5 px-3 py-1 text-center text-sm text-foreground/80 ring-1 ring-white/10">
                      {o}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="mt-7">
              <ProgressBar raised={featured.raised} goal={featured.goal_amount} />
            </div>

            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-foreground/55">
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="h-4 w-4 text-gold/80" aria-hidden /> Orders close {fmt(featured.end_date)}
              </span>
              {featured.is_open ? <Countdown endDate={featured.end_date} className="font-mono text-xs uppercase tracking-[0.16em] text-gold" /> : null}
            </p>

            <div className="mt-auto pt-8">
              <Link href={href} className="cta-primary btn-shine text-sm uppercase tracking-[0.18em]">
                {featured.is_open ? 'Order now' : 'Preview'}
              </Link>
            </div>
          </div>
        </article>

        {others.length ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((c) => (
              <Link key={c.id} href={`/fundraising/${c.slug}`} className="reveal glass glass-card-lift flex items-center gap-4 rounded-2xl p-4">
                <span
                  className="relative z-10 h-16 w-16 shrink-0 rounded-xl bg-black/40 bg-cover bg-center"
                  style={{ backgroundImage: `url(${c.products[0]?.image_urls[0] || '/logo.png'})` }}
                />
                <span className="relative z-10 min-w-0">
                  <span className="block truncate font-serif font-bold text-foreground">{c.products[0]?.name ?? c.name}</span>
                  <span className="block text-xs text-foreground/55">
                    {c.products[0] ? `${peso(c.products[0].price)} · ` : ''}closes {fmt(c.end_date)}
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
