import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DriveSlide } from '@/components/site/home/DriveShowcase';
import { loadCampaignBySlug, todayIsoDate } from '@/lib/campaigns';

export const revalidate = 60;

type Props = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  try {
    return await loadCampaignBySlug(slug);
  } catch (error) {
    console.error('[shop] load failed:', error);
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const item = await load(slug);
  const product = item?.products[0];
  if (!item || !product) return { title: 'Chapter Shop' };
  const photo = product.image_urls[0] ?? item.image_urls[0];
  return {
    title: `${product.name} · Chapter Shop`,
    description: product.description || item.summary || `Part of ${item.name}. Every purchase supports the chapter.`,
    openGraph: photo ? { images: [photo] } : undefined,
  };
}

export default async function ShopItemPage({ params }: Props) {
  const { slug } = await params;
  const item = await load(slug);
  if (!item) notFound();

  const ended = item.end_date < todayIsoDate() || item.status !== 'active' || item.products.length === 0;

  return (
    <main className="relative overflow-hidden pb-20 pt-28 md:pt-36">
      <div className="pointer-events-none absolute -left-40 top-10 h-96 w-96 rounded-full bg-maroon/30 blur-3xl" aria-hidden />
      <div className="home-container relative">
        <Link href="/shop" className="mb-6 inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-foreground/60 hover:text-gold">
          <ArrowLeft className="h-4 w-4" aria-hidden /> All items
        </Link>

        {ended ? (
          <div className="glass rounded-3xl px-6 py-14 text-center">
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.24em] text-gold/80">{item.name}</p>
            <p className="mt-3 font-serif text-2xl font-bold">This fundraiser has ended.</p>
            <p className="mt-2 text-foreground/60">Thank you to everyone who ordered. See what else is in the shop.</p>
            <Link href="/shop" className="mt-6 inline-flex items-center gap-2 text-gold hover:underline">
              Back to the shop
            </Link>
          </div>
        ) : (
          <DriveSlide campaign={item} />
        )}
      </div>
    </main>
  );
}
