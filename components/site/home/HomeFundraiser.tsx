import { CalendarClock, Package } from 'lucide-react';
import Countdown from '@/components/site/fundraising/Countdown';
import ProgressBar from '@/components/site/fundraising/ProgressBar';
import { peso } from '@/components/site/fundraising/format';
import QuickOrder from '@/components/site/fundraising/QuickOrder';
import type { PublicCampaign } from '@/lib/campaigns';
import { framedImageStyles } from '@/lib/imageFraming';
import SectionHeading from './SectionHeading';

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const fmt = (ymd: string) => dateFmt.format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`));

/** One drive: product photo on one side; details, size, quantity and Order on the other. */
function DriveCard({ campaign }: { campaign: PublicCampaign }) {
  const product = campaign.products[0];
  const [photoUrl, hoverUrl] = product.image_urls;
  const photo = photoUrl ? framedImageStyles(photoUrl) : null;
  const hoverPhoto = hoverUrl ? framedImageStyles(hoverUrl) : null;

  return (
    <article
      id={`drive-${campaign.slug}`}
      className="reveal glass grid scroll-mt-28 overflow-hidden rounded-[var(--frame-radius,1.5rem)] md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]"
    >
      <div className="group relative z-10 aspect-square overflow-hidden bg-black/40 md:aspect-auto md:min-h-[480px]">
        {photo ? (
          <>
            {/* Wrappers carry each photo's saved zoom; the images keep their hover motion. */}
            <div className="absolute inset-0" style={photo.wrapper}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo.src}
                alt={product.name}
                style={photo.img}
                className={`absolute inset-0 h-full w-full object-cover transition duration-700 ease-out group-hover:scale-105 ${hoverPhoto ? 'group-hover:opacity-0' : ''}`}
              />
            </div>
            {hoverPhoto ? (
              <div className="absolute inset-0" style={hoverPhoto.wrapper}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={hoverPhoto.src}
                  alt=""
                  style={hoverPhoto.img}
                  className="absolute inset-0 h-full w-full scale-105 object-cover opacity-0 transition duration-700 ease-out group-hover:scale-100 group-hover:opacity-100"
                />
              </div>
            ) : null}
          </>
        ) : (
          <span className="grid h-full place-items-center bg-[radial-gradient(circle_at_30%_20%,rgba(212,175,55,0.18),transparent_60%)]">
            <Package className="h-14 w-14 text-gold/50" aria-hidden />
          </span>
        )}
        {product.remaining === 0 ? (
          <span className="absolute inset-0 grid place-items-center bg-black/60 font-mono text-sm uppercase tracking-[0.3em] text-foreground/80">
            Sold out
          </span>
        ) : null}
      </div>

      <div className="relative z-10 flex flex-col p-6 md:p-10">
        <p className="inline-flex w-fit items-center gap-2 rounded-full border border-gold/30 bg-black/40 px-3 py-1 font-mono text-[0.65rem] uppercase tracking-[0.22em] text-gold">
          <span className={`h-1.5 w-1.5 rounded-full ${campaign.is_open ? 'animate-pulse bg-emerald-400' : 'bg-foreground/40'}`} aria-hidden />
          {campaign.is_open ? 'Taking orders' : `Opens ${fmt(campaign.start_date)}`}
        </p>

        <p className="mt-5 font-mono text-[0.7rem] uppercase tracking-[0.2em] text-foreground/45">{campaign.name}</p>
        <h3 className="mt-2 font-serif text-3xl font-bold leading-tight text-foreground md:text-4xl">{product.name}</h3>
        <p className="mt-2 font-serif text-3xl font-bold text-gold">{peso(product.price)}</p>
        {product.description || campaign.summary ? (
          <p className="mt-3 text-sm leading-relaxed text-foreground/65">{product.description || campaign.summary}</p>
        ) : null}

        <QuickOrder campaign={campaign} product={product} />

        <div className="mt-auto pt-8">
          <ProgressBar raised={campaign.raised} goal={campaign.goal_amount} />
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-foreground/55">
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="h-4 w-4 text-gold/80" aria-hidden /> Orders close {fmt(campaign.end_date)}
            </span>
            {campaign.is_open ? (
              <Countdown endDate={campaign.end_date} className="font-mono text-xs uppercase tracking-[0.16em] text-gold" />
            ) : null}
          </p>
        </div>
      </div>
    </article>
  );
}

/** Fundraising section: one order card per active drive. Hidden when nothing is on sale. */
export default function HomeFundraiser({ campaigns }: { campaigns: PublicCampaign[] }) {
  const drives = campaigns.filter((c) => c.products.length > 0);
  if (drives.length === 0) return null;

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
        <div className="mt-12 grid gap-8">
          {drives.map((campaign) => (
            <DriveCard key={campaign.id} campaign={campaign} />
          ))}
        </div>
      </div>
    </section>
  );
}
