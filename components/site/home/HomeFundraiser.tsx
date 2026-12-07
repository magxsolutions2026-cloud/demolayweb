import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { PublicCampaign } from '@/lib/campaigns';
import DriveShowcase from './DriveShowcase';
import SectionHeading from './SectionHeading';

/** Fundraising section: a carousel of active drives, each in a framed product showcase. Hidden when nothing is on sale. */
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
        <div className="reveal mt-12">
          <DriveShowcase drives={drives} />
        </div>
        <div className="mt-8 flex justify-center">
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-gold/85 transition hover:text-gold"
          >
            See everything in the Shop <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
