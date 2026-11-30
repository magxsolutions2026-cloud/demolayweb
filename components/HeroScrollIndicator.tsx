'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';

const SCROLL_SHOW_MAX = 72;

/** One upright longsword (tip up), drawn in a 64×64 box and centered on x = 32. */
function Sword({ id, angle }: { id: string; angle: number }) {
  return (
    <g transform={`translate(0 3) rotate(${angle} 32 24)`}>
      {/* Blade: bevelled two-tone steel with a center fuller */}
      <path d="M32 3.5 L34.7 9.5 L34.4 40 L29.6 40 L29.3 9.5 Z" fill={`url(#${id}-blade)`} />
      <path d="M32 3.5 L32 40" stroke={`url(#${id}-edge)`} strokeWidth="0.6" />
      <path d="M32 11 L32 36.5" stroke="#6b5214" strokeWidth="1.1" strokeLinecap="round" opacity="0.55" />
      {/* Cross-guard with slightly drooping quillons */}
      <path
        d="M22.2 39.4 Q22 41.9 23.4 42.3 L40.6 42.3 Q42 41.9 41.8 39.4 Q32 41.2 22.2 39.4 Z"
        fill={`url(#${id}-gold)`}
        stroke="#5c4510"
        strokeWidth="0.5"
      />
      <circle cx="32" cy="41.1" r="1.6" fill="#f6e39a" stroke="#5c4510" strokeWidth="0.4" />
      {/* Leather-wrapped grip */}
      <rect x="30.5" y="42.3" width="3" height="9.4" rx="1" fill="#3b2410" stroke="#5c4510" strokeWidth="0.4" />
      <path
        d="M30.5 44.2 L33.5 45.2 M30.5 46.4 L33.5 47.4 M30.5 48.6 L33.5 49.6"
        stroke="#d4af37"
        strokeWidth="0.45"
        opacity="0.8"
      />
      {/* Wheel pommel */}
      <circle cx="32" cy="54.1" r="2.6" fill={`url(#${id}-gold)`} stroke="#5c4510" strokeWidth="0.5" />
      <circle cx="32" cy="54.1" r="0.9" fill="#8a6d1d" />
    </g>
  );
}

/** Two crossed longswords in gold and steel that duel: wind up, strike and clash with a spark. */
function CrossedSwords({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 64 64" className={className} role="presentation" focusable="false">
      <defs>
        <linearGradient id={`${id}-blade`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fbf3d6" />
          <stop offset="0.48" stopColor="#e9d27f" />
          <stop offset="0.52" stopColor="#b8912a" />
          <stop offset="1" stopColor="#8a6d1d" />
        </linearGradient>
        <linearGradient id={`${id}-edge`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fffbe8" />
          <stop offset="1" stopColor="#fffbe8" stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id={`${id}-gold`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#f6e39a" />
          <stop offset="0.5" stopColor="#d4af37" />
          <stop offset="1" stopColor="#8a6d1d" />
        </linearGradient>
        <filter id={`${id}-shadow`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="1" stdDeviation="0.8" floodColor="#000" floodOpacity="0.6" />
        </filter>
      </defs>
      <g filter={`url(#${id}-shadow)`}>
        <g className="sword-duel-left">
          <Sword id={id} angle={-40} />
        </g>
        <g className="sword-duel-right">
          <Sword id={id} angle={40} />
        </g>
      </g>
      {/* Clash spark where the blades meet */}
      <g className="sword-duel-spark">
        <path
          d="M32 20.5 L33.2 25.8 L38.5 27 L33.2 28.2 L32 33.5 L30.8 28.2 L25.5 27 L30.8 25.8 Z"
          fill="#fffbe8"
        />
        <circle cx="32" cy="27" r="2.2" fill="#fff6c8" />
      </g>
    </svg>
  );
}

export default function HeroScrollIndicator({ targetId = 'about' }: { targetId?: string }) {
  const [visible, setVisible] = useState(true);
  const rafRef = useRef<number | null>(null);

  const syncVisibility = useCallback(() => {
    rafRef.current = null;
    setVisible(window.scrollY <= SCROLL_SHOW_MAX);
  }, []);

  useEffect(() => {
    const initRaf = window.requestAnimationFrame(() => syncVisibility());

    const onScroll = () => {
      if (rafRef.current == null) {
        rafRef.current = window.requestAnimationFrame(syncVisibility);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      cancelAnimationFrame(initRaf);
      window.removeEventListener('scroll', onScroll);
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [syncVisibility]);

  const handleActivate = () => {
    const el = document.getElementById(targetId);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div
      className="hero-scroll-indicator pointer-events-none absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center md:bottom-8"
      aria-hidden={!visible}
    >
      <button
        type="button"
        onClick={handleActivate}
        tabIndex={visible ? 0 : -1}
        className={`pointer-events-auto flex cursor-pointer flex-col items-center border-0 bg-transparent p-0 transition-[opacity,visibility] duration-500 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold/70 ${
          visible ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        style={{ visibility: visible ? 'visible' : 'hidden' }}
        aria-label="Scroll to explore — go to the next section"
      >
        <span className="hero-scroll-motion flex flex-col items-center gap-2.5 md:gap-3">
          <span className="text-[0.65rem] font-semibold uppercase tracking-[0.28em] text-gold/95 md:text-xs">
            Scroll to Explore
          </span>
          <span className="text-gold" aria-hidden>
            <CrossedSwords className="h-10 w-10 drop-shadow-[0_0_6px_rgba(212,175,55,0.35)] md:h-12 md:w-12" />
          </span>
        </span>
      </button>
    </div>
  );
}
