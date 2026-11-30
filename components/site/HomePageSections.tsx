import type React from 'react';
import { orbitron } from '@/app/fonts';
import HomeHeroVideoDynamic from '@/components/site/HomeHeroVideoDynamic';
import InteractiveHeroHUD from '@/components/site/InteractiveHeroHUD';
import HomeFundraiser from '@/components/site/home/HomeFundraiser';
import HomeGlobe from '@/components/site/home/HomeGlobe';
import HomeHappenings from '@/components/site/home/HomeHappenings';
import HomeJoinBand from '@/components/site/home/HomeJoinBand';
import HomeVirtues from '@/components/site/home/HomeVirtues';
import type { HomeData } from '@/lib/homeData';

/**
 * Entire home route layout, told as a story: hero, who we are, virtues, what's happening, the wider
 * Philippine jurisdiction, and how to join. Officers and contact details have their own pages. Sections live in components/site/home.
 */
export default function HomePageSections({ data }: { data: HomeData }) {
  return (
    <main
      className={`${orbitron.variable} relative`}
      // Point every font utility (serif, sans, mono) at Orbitron for the whole landing page.
      style={{ '--font-serif': 'var(--font-orbitron)', '--font-sans': 'var(--font-orbitron)', '--font-mono': 'var(--font-orbitron)', fontFamily: 'var(--font-orbitron)' } as React.CSSProperties}
    >
      <div className="pointer-events-none fixed inset-x-0 top-0 z-0 h-[100dvh] w-full overflow-hidden" aria-hidden>
        <HomeHeroVideoDynamic />
      </div>
      <section id="home" className="relative z-10 min-h-[100dvh] w-full">
        <InteractiveHeroHUD />
      </section>

      <div className="relative z-10 w-full">
        <HomeVirtues />
        <HomeHappenings events={data.events} news={data.news} />
        <HomeFundraiser campaigns={data.campaigns} />
        <HomeGlobe />
        <HomeJoinBand />
      </div>
    </main>
  );
}
