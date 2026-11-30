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
      </div>
    </section>
  );
}
