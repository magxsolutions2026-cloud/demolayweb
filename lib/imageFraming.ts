import type { CSSProperties } from 'react';

/**
 * Photo framing (focal point + zoom) stored inside the image URL as a fragment, e.g.
 * `https://…/shirt.jpg#frame=40,30,120`. Browsers ignore the fragment when loading the image,
 * so framed URLs fit the existing `image_urls` columns without a schema change.
 */
export type ImageFraming = { x: number; y: number; zoom: number };

export const DEFAULT_FRAMING: ImageFraming = { x: 50, y: 50, zoom: 100 };

const FRAME_RE = /#frame=(\d{1,3}),(\d{1,3}),(\d{1,3})$/;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(v)));

export function parseFramedImage(url: string): { src: string; framing: ImageFraming } {
  const match = FRAME_RE.exec(url);
  if (!match) return { src: url, framing: DEFAULT_FRAMING };
  return {
    src: url.slice(0, match.index),
    framing: {
      x: clamp(Number(match[1]), 0, 100),
      y: clamp(Number(match[2]), 0, 100),
      zoom: clamp(Number(match[3]), 100, 200),
    },
  };
}

/** The image URL with framing attached; default framing leaves the URL plain. */
export function withFraming(url: string, framing: ImageFraming): string {
  const { src } = parseFramedImage(url);
  const x = clamp(framing.x, 0, 100);
  const y = clamp(framing.y, 0, 100);
  const zoom = clamp(framing.zoom, 100, 200);
  if (x === DEFAULT_FRAMING.x && y === DEFAULT_FRAMING.y && zoom === DEFAULT_FRAMING.zoom) return src;
  return `${src}#frame=${x},${y},${zoom}`;
}

/**
 * Styles for an `object-cover` <img> inside an `overflow-hidden` box. Put `wrapper` on an
 * absolute `inset-0` element around the image (it carries the zoom) and `img` on the image.
 */
export function framedImageStyles(url: string): { src: string; wrapper: CSSProperties; img: CSSProperties } {
  const { src, framing } = parseFramedImage(url);
  const origin = `${framing.x}% ${framing.y}%`;
  return {
    src,
    wrapper: framing.zoom > 100 ? { transform: `scale(${framing.zoom / 100})`, transformOrigin: origin } : {},
    img: { objectPosition: origin },
  };
}

/** Background-image style for small thumbnails: cover crop centered on the focal point. */
export function framedBackgroundStyle(url: string): CSSProperties {
  const { src, framing } = parseFramedImage(url);
  return {
    backgroundImage: `url(${src})`,
    backgroundSize: 'cover',
    backgroundPosition: `${framing.x}% ${framing.y}%`,
  };
}
