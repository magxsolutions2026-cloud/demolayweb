import Link from 'next/link';
import { Package } from 'lucide-react';
import type { CampaignProduct } from '@/lib/campaigns';

export const peso = (n: number) => `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export function StockBadge({ product }: { product: Pick<CampaignProduct, 'remaining'> }) {
  if (product.remaining == null) return null;
  if (product.remaining === 0)
    return <span className="rounded-full bg-black/70 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-foreground/70">Sold out</span>;
  if (product.remaining <= 10)
    return (
      <span className="rounded-full bg-[#730e1b]/90 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-amber-100">
        Only {product.remaining} left
      </span>
    );
  return null;
}

/** Product card for the landing showcase: hover swaps to the second photo and zooms. */
export default function ProductTile({ product, href }: { product: CampaignProduct; href: string }) {
  const [first, second] = product.image_urls;
  const soldOut = product.remaining === 0;
  return (
    <Link
      href={href}
      className={`group reveal glass glass-card-lift flex flex-col rounded-[var(--frame-radius,1.25rem)] p-2.5 ${soldOut ? 'opacity-70' : ''}`}
    >
      <div className="relative aspect-square overflow-hidden rounded-[calc(var(--frame-radius,1.25rem)-6px)] bg-black/40">
        {first ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={first}
              alt={product.name}
              loading="lazy"
              className={`absolute inset-0 h-full w-full object-cover transition duration-700 ease-out group-hover:scale-110 ${second ? 'group-hover:opacity-0' : ''}`}
            />
            {second ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={second}
                alt=""
                loading="lazy"
                className="absolute inset-0 h-full w-full scale-105 object-cover opacity-0 transition duration-700 ease-out group-hover:scale-100 group-hover:opacity-100"
              />
            ) : null}
          </>
        ) : (
          <div className="grid h-full place-items-center bg-[radial-gradient(circle_at_30%_20%,rgba(212,175,55,0.18),transparent_60%)]">
            <Package className="h-10 w-10 text-gold/50" aria-hidden />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
        <span className="absolute bottom-2.5 left-2.5 rounded-full bg-black/60 px-3 py-1 font-serif text-sm font-bold text-gold backdrop-blur">
          {peso(product.price)}
        </span>
        <span className="absolute right-2.5 top-2.5">
          <StockBadge product={product} />
        </span>
      </div>
      <div className="relative z-10 px-1.5 pb-1.5 pt-3">
        <h3 className="truncate font-serif text-base font-bold text-foreground">{product.name}</h3>
        {product.options.length ? (
          <p className="mt-1 truncate text-xs text-foreground/55">
            <span className="text-foreground/40">{product.option_label}:</span> {product.options.join(' · ')}
          </p>
        ) : product.description ? (
          <p className="mt-1 truncate text-xs text-foreground/55">{product.description}</p>
        ) : null}
      </div>
    </Link>
  );
}
