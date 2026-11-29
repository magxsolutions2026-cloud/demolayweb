import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CalendarClock, Info } from 'lucide-react';
import Countdown from '@/components/site/fundraising/Countdown';
import DriveStorefront from '@/components/site/fundraising/DriveStorefront';
import ProgressBar from '@/components/site/fundraising/ProgressBar';
import { loadCampaignBySlug, todayIsoDate } from '@/lib/campaigns';

/** Stock and progress refresh at most every 15 seconds. */
export const revalidate = 15;

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const fmt = (ymd: string) => dateFmt.format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`));

async function getCampaign(slug: string) {
  try {
    return await loadCampaignBySlug(slug);
  } catch (error) {
    console.error('[fundraising] load failed', error);
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const campaign = await getCampaign(slug);
  if (!campaign) return { title: 'Fundraiser not found' };
  const image = campaign.image_urls[0] || campaign.products[0]?.image_urls[0];
  return {
    title: `${campaign.name} · T. De Leon Chapter 47`,
    description: campaign.summary || `Support T. De Leon Chapter 47 by ordering from ${campaign.name}.`,
    openGraph: image ? { images: [image] } : undefined,
  };
}

export default async function FundraisingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const campaign = await getCampaign(slug);
  if (!campaign) notFound();

  const banner = campaign.image_urls[0];
  const upcoming = campaign.status === 'active' && todayIsoDate() < campaign.start_date;
  const statusLabel = campaign.is_open ? 'Taking orders' : upcoming ? `Opens ${fmt(campaign.start_date)}` : 'Orders closed';

  return (
    <main className="pb-32 pt-24 md:pt-28">
      <div className="home-container">
        <Link href="/#shop" className="inline-flex items-center gap-1.5 text-sm text-foreground/55 transition hover:text-gold">
          <ArrowLeft className="h-4 w-4" /> Back to home
        </Link>

        <header className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-gold/30 bg-black/40 px-3 py-1 font-mono text-[0.65rem] uppercase tracking-[0.22em] text-gold">
              <span className={`h-1.5 w-1.5 rounded-full ${campaign.is_open ? 'animate-pulse bg-emerald-400' : 'bg-foreground/40'}`} aria-hidden />
              {statusLabel}
            </p>
            <h1 className="mt-4 font-serif text-4xl font-bold leading-[1.05] tracking-tight md:text-6xl">{campaign.name}</h1>
            {campaign.summary ? <p className="mt-4 max-w-xl text-base leading-relaxed text-foreground/65 md:text-lg">{campaign.summary}</p> : null}

            <div className="mt-8 max-w-xl">
              <ProgressBar raised={campaign.raised} goal={campaign.goal_amount} />
            </div>
            <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-foreground/55">
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="h-4 w-4 text-gold/80" /> Orders close {fmt(campaign.end_date)}
              </span>
              {campaign.is_open ? <Countdown endDate={campaign.end_date} className="font-mono text-xs uppercase tracking-[0.16em] text-gold" /> : null}
            </p>
          </div>

          {banner ? (
            <div className="glass overflow-hidden rounded-[1.6rem] p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={banner} alt="" className="aspect-[4/3] w-full rounded-[1.25rem] object-cover" />
            </div>
          ) : null}
        </header>

        {campaign.description ? (
          <div className="glass mt-10 flex gap-3 rounded-2xl p-5 text-sm leading-relaxed text-foreground/70">
            <Info className="relative z-10 mt-0.5 h-5 w-5 shrink-0 text-gold" />
            <p className="relative z-10 whitespace-pre-line">{campaign.description}</p>
          </div>
        ) : null}

        <section className="mt-12" aria-label="Items">
          {campaign.products.length ? (
            <DriveStorefront campaign={campaign} />
          ) : (
            <p className="glass rounded-2xl p-8 text-center text-foreground/60">Items for this drive will be posted soon.</p>
          )}
        </section>
      </div>
    </main>
  );
}
