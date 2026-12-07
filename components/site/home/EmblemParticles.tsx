'use client';

import { useEffect, useRef } from 'react';

type Rgb = [number, number, number];

/**
 * Particle colors per logo: each sampled pixel snaps to the nearest color, so particles draw one color
 * batch at a time. The last color is drawn dimmer (outlines and shadows).
 */
const PALETTES: Record<'demolay' | 'lodge', Rgb[]> = {
  demolay: [
    [240, 201, 72], // gold
    [196, 140, 40], // deep gold
    [200, 40, 52], // red
    [40, 52, 140], // navy
    [245, 240, 228], // white
    [90, 70, 40], // dark outline
  ],
  lodge: [
    [246, 244, 240], // white
    [222, 36, 44], // red
    [160, 160, 160], // gray
    [30, 26, 26], // black
  ],
};

type Particle = { hx: number; hy: number; x: number; y: number; vx: number; vy: number; c: number; seed: number };

function nearest(palette: Rgb[], r: number, g: number, b: number) {
  let best = 0;
  let bestD = Infinity;
  palette.forEach(([pr, pg, pb], i) => {
    const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/**
 * A logo as a field of particles. They gather into the logo when it scrolls into view, scatter away from the
 * cursor or finger, and drift back. Canvas 2D, paused off screen and in hidden tabs; reduced-motion users get
 * the still logo. `fine` packs small particles edge to edge so lettering stays readable at rest.
 */
export default function EmblemParticles({
  src,
  palette = 'demolay',
  fine = false,
  label,
  className = '',
}: {
  src: string;
  palette?: keyof typeof PALETTES;
  fine?: boolean;
  label: string;
  className?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!wrap || !canvas || !ctx) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const colors = PALETTES[palette];
    const fill = colors.map(([r, g, b]) => `rgb(${r},${g},${b})`);
    let particles: Particle[] = [];
    let W = 0;
    let H = 0;
    let dot = 2;
    let raf = 0;
    let visible = false;
    let disposed = false;
    const pointer = { x: -9999, y: -9999, active: false };
    const img = new Image();
    img.decoding = 'async';
    img.src = src;

    /** Samples the emblem at the current size into particle homes. */
    const build = () => {
      const rect = wrap.getBoundingClientRect();
      W = Math.max(1, Math.round(rect.width));
      H = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const scale = Math.min(W / img.naturalWidth, H / img.naturalHeight) * 0.94;
      const iw = Math.round(img.naturalWidth * scale);
      const ih = Math.round(img.naturalHeight * scale);
      const ox = Math.round((W - iw) / 2);
      const oy = Math.round((H - ih) / 2);
      const off = document.createElement('canvas');
      off.width = iw;
      off.height = ih;
      const octx = off.getContext('2d', { willReadFrequently: true });
      if (!octx || !iw || !ih) return;
      octx.drawImage(img, 0, 0, iw, ih);
      const data = octx.getImageData(0, 0, iw, ih).data;

      // Fewer, larger dots on small screens keep phones smooth; `fine` logos stay dense and gap-free.
      const step = fine ? 2 : W < 420 ? 4 : 3;
      dot = fine ? step : step - 1;
      const next: Particle[] = [];
      for (let y = 0; y < ih; y += step) {
        for (let x = 0; x < iw; x += step) {
          const i = (y * iw + x) * 4;
          if (data[i + 3] < 128) continue;
          const hx = ox + x;
          const hy = oy + y;
          const prev = particles[next.length];
          const start = reduce
            ? { x: hx, y: hy }
            : prev
              ? { x: prev.x, y: prev.y }
              : { x: W / 2 + (Math.random() - 0.5) * W * 1.4, y: H / 2 + (Math.random() - 0.5) * H * 1.4 };
          next.push({ hx, hy, ...start, vx: 0, vy: 0, c: nearest(colors, data[i], data[i + 1], data[i + 2]), seed: Math.random() * Math.PI * 2 });
        }
      }
      particles = next;
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, W, H);
      // Soft gold halo behind the emblem.
      const halo = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.55);
      halo.addColorStop(0, 'rgba(212,175,55,0.16)');
      halo.addColorStop(1, 'rgba(212,175,55,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, W, H);

      const R = Math.max(60, W * 0.16);
      // A tiny shimmer while idle (none for `fine` logos, so their text stays sharp).
      const wobble = fine ? 0 : 0.6;
      for (const p of particles) {
        if (!reduce) {
          const tx = p.hx + Math.sin(t * 0.0012 + p.seed) * wobble;
          const ty = p.hy + Math.cos(t * 0.001 + p.seed) * wobble;
          p.vx += (tx - p.x) * 0.045;
          p.vy += (ty - p.y) * 0.045;
          if (pointer.active) {
            const dx = p.x - pointer.x;
            const dy = p.y - pointer.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < R * R) {
              const d = Math.sqrt(d2) || 1;
              const f = (1 - d / R) * 6;
              p.vx += (dx / d) * f;
              p.vy += (dy / d) * f;
            }
          }
          p.vx *= 0.82;
          p.vy *= 0.82;
          p.x += p.vx;
          p.y += p.vy;
        }
      }
      // Glowy additive blend for the emblem; plain painting for `fine` logos so black text stays black.
      ctx.globalCompositeOperation = fine ? 'source-over' : 'lighter';
      for (let c = 0; c < fill.length; c += 1) {
        ctx.fillStyle = fill[c];
        ctx.globalAlpha = fine ? 1 : c === fill.length - 1 ? 0.55 : 0.9;
        for (const p of particles) if (p.c === c) ctx.fillRect(p.x, p.y, dot, dot);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    };

    const loop = (t: number) => {
      raf = 0;
      if (disposed || !visible || document.hidden) return;
      draw(t);
      raf = requestAnimationFrame(loop);
    };
    const start = () => {
      if (!raf && visible && !document.hidden && particles.length) raf = requestAnimationFrame(loop);
    };

    const ready = () => {
      if (disposed) return;
      build();
      if (reduce) draw(0);
      else start();
    };
    if (img.complete && img.naturalWidth) ready();
    else img.onload = ready;

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible && !reduce) start();
      },
      { rootMargin: '120px' },
    );
    io.observe(wrap);

    const ro = new ResizeObserver(() => {
      if (!img.naturalWidth) return;
      build();
      if (reduce) draw(0);
    });
    ro.observe(wrap);

    const move = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      pointer.x = e.clientX - r.left;
      pointer.y = e.clientY - r.top;
      pointer.active = true;
    };
    const leave = () => {
      pointer.active = false;
    };
    const onVisibility = () => start();
    if (!reduce) {
      canvas.addEventListener('pointermove', move);
      canvas.addEventListener('pointerdown', move);
      canvas.addEventListener('pointerleave', leave);
      canvas.addEventListener('pointerup', leave);
      document.addEventListener('visibilitychange', onVisibility);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerdown', move);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('pointerup', leave);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [src, palette, fine]);

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <canvas ref={canvasRef} className="absolute inset-0 touch-pan-y" role="img" aria-label={label} />
    </div>
  );
}
