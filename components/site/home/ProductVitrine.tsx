'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { bezelInnerPath, type BezelFrame } from '@/lib/bezelPath';
import { framedBackgroundStyle, framedImageStyles } from '@/lib/imageFraming';

/** Bezel proportions for the product case; a smaller copy of the site frame (SiteFrame.tsx). */
const geometry = (w: number, h: number): BezelFrame => {
  const lg = w >= 520;
  const inset = lg ? 12 : 9;
  const radius = lg ? 24 : 18;
  const top = Math.min(lg ? 118 : 92, w * 0.24);
  // Notch sits toward the top-left corner (just past the rounded corner), not centered.
  return { w, h, inset, radius, top, bottom: Math.min(lg ? 90 : 70, w * 0.18), depth: lg ? 34 : 28, cx: inset + radius + top + 6 };
};

/**
 * Product display case: photos sit inside a gunmetal bezel with the site's notched top edge. The notch
 * carries the drive status; photos crossfade, with chamfered thumbnails and swipe to change.
 */
export default function ProductVitrine({
  photos,
  name,
  status,
  live,
  soldOut,
}: {
  photos: string[];
  name: string;
  status: string;
  live: boolean;
  soldOut: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const uid = useId().replace(/:/g, '');
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [index, setIndex] = useState(0);
  const swipeFrom = useRef<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const frame = size && size.w > 0 && size.h > 0 ? geometry(size.w, size.h) : null;
  const inner = frame ? bezelInnerPath(frame) : '';
  const count = photos.length;
  const go = (next: number) => setIndex(((next % count) + count) % count);

  return (
    <div
      ref={ref}
      className="vitrine group relative h-full min-h-[22rem] w-full overflow-hidden sm:min-h-[28rem]"
      onPointerDown={(e) => {
        swipeFrom.current = e.clientX;
      }}
      onPointerUp={(e) => {
        const from = swipeFrom.current;
        swipeFrom.current = null;
        if (from == null || count < 2) return;
        const dx = e.clientX - from;
        if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
      }}
    >
      {/* Glass: photos (or the crest) clipped to the bezel's inner edge */}
      <div className="absolute inset-0 bg-[#070607]" style={inner ? { clipPath: `path('${inner}')` } : undefined}>
        {count ? (
          photos.map((url, i) => {
            const s = framedImageStyles(url);
            return (
              <div
                key={s.src}
                className={`vitrine-photo absolute inset-0 ${i === index ? 'opacity-100' : 'opacity-0'}`}
                style={s.wrapper}
                aria-hidden={i !== index}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- remote storage URL */}
                <img
                  src={s.src}
                  alt={i === index ? name : ''}
                  style={s.img}
                  draggable={false}
                  className="h-full w-full select-none object-cover transition duration-[1200ms] ease-out group-hover:scale-[1.04]"
                />
              </div>
            );
          })
        ) : (
          <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_50%_40%,rgba(115,14,27,0.45),transparent_65%)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon-192.png" alt="" className="absolute h-[62%] w-auto opacity-[0.12] grayscale" />
            <span className="relative font-serif text-[clamp(4rem,12vw,7rem)] font-bold leading-none text-gold/80 [text-shadow:0_0_40px_rgba(212,175,55,0.45)]">
              {name.trim().charAt(0).toUpperCase() || '?'}
            </span>
          </div>
        )}
        <div className="vitrine-scan pointer-events-none absolute inset-0" aria-hidden />
        <div className="vitrine-sweep pointer-events-none absolute inset-0" aria-hidden />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.55))]" aria-hidden />
        {soldOut ? (
          <span className="absolute inset-0 grid place-items-center bg-black/60 font-mono text-sm uppercase tracking-[0.35em] text-foreground/85">
            Sold out
          </span>
        ) : null}
      </div>

      {/* Bezel */}
      {frame ? (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${frame.w} ${frame.h}`} preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id={`${uid}-bezel`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#4a4446" />
              <stop offset="0.25" stopColor="#1a1719" />
              <stop offset="0.6" stopColor="#0d0b0c" />
              <stop offset="0.85" stopColor="#2b2628" />
              <stop offset="1" stopColor="#6b5f4a" />
            </linearGradient>
            <linearGradient id={`${uid}-edge`} x1="0" x2="1" y1="0" y2="1">
              <stop offset="0" stopColor="rgba(255,255,255,0.45)" />
              <stop offset="0.45" stopColor="rgba(212,175,55,0.35)" />
              <stop offset="1" stopColor="rgba(115,14,27,0.8)" />
            </linearGradient>
            <filter id={`${uid}-blur`} x="-5%" y="-5%" width="110%" height="110%">
              <feGaussianBlur stdDeviation="6" />
            </filter>
            <clipPath id={`${uid}-inner`}>
              <path d={inner} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${uid}-inner)`}>
            <path d={inner} fill="none" stroke="#000" strokeOpacity="0.8" strokeWidth="16" filter={`url(#${uid}-blur)`} />
          </g>
          <path d={`M0 0H${frame.w}V${frame.h}H0Z ${inner}`} fill={`url(#${uid}-bezel)`} fillRule="evenodd" />
          <path d={inner} fill="none" stroke="#000" strokeOpacity="0.6" strokeWidth="3" />
          <path d={inner} fill="none" stroke={`url(#${uid}-edge)`} strokeWidth="1.2" />
          {/* HUD corner ticks inside the glass */}
          {(() => {
            const o = frame.inset + 12;
            const l = 14;
            const t = frame.inset + frame.depth + 10;
            return (
              <g stroke="rgba(212,175,55,0.75)" strokeWidth="1.5" fill="none">
                <path d={`M${o} ${t + l}V${t}H${o + l}`} />
                <path d={`M${frame.w - o - l} ${t}H${frame.w - o}V${t + l}`} />
                <path d={`M${o} ${frame.h - o - l}V${frame.h - o}H${o + l}`} />
                <path d={`M${frame.w - o - l} ${frame.h - o}H${frame.w - o}V${frame.h - o - l}`} />
              </g>
            );
          })()}
        </svg>
      ) : null}

      {/* Status in the notch */}
      {frame ? (
        <p
          className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 whitespace-nowrap font-mono text-[0.6rem] uppercase tracking-[0.24em] text-gold sm:text-[0.65rem]"
          style={{ top: frame.inset + frame.depth / 2, left: frame.cx }}
        >
          <span className={`vitrine-dot h-1.5 w-1.5 rounded-full ${live ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-foreground/40'}`} aria-hidden />
          {status}
        </p>
      ) : null}

      {/* Thumbnails */}
      {count > 1 && frame ? (
        <div
          className="absolute flex gap-2"
          style={{ left: frame.inset + 16, bottom: frame.inset + 16 }}
          role="group"
          aria-label="Product photos"
        >
          {photos.map((url, i) => (
              <button
                key={url}
                type="button"
                onClick={() => go(i)}
                aria-label={`Show photo ${i + 1} of ${count}`}
                aria-pressed={i === index}
                className={`vitrine-thumb h-11 w-11 bg-cover transition sm:h-12 sm:w-12 ${i === index ? 'vitrine-thumb-active' : 'opacity-60 hover:opacity-100'}`}
                style={framedBackgroundStyle(url)}
              />
            ))}
        </div>
      ) : null}
      {count > 1 && frame ? (
        <p
          className="absolute font-mono text-[0.65rem] tracking-[0.2em] text-foreground/60"
          style={{ right: frame.inset + 18, bottom: frame.inset + 18 }}
          aria-live="polite"
        >
          {String(index + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
        </p>
      ) : null}
    </div>
  );
}
