'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { parseFramedImage } from '@/lib/imageFraming';

/**
 * Full-screen photo viewer: the whole picture (no crop), arrows / swipe / ← → to move, thumbnails,
 * and Esc, ✕ or a click on the backdrop to close. `index` null means closed.
 */
export default function PhotoLightbox({
  photos,
  index,
  alt,
  onIndex,
  onClose,
}: {
  photos: string[];
  index: number | null;
  alt: string;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const swipeFrom = useRef<number | null>(null);
  const open = index != null && photos.length > 0;
  const count = photos.length;
  const go = (next: number) => onIndex(((next % count) + count) % count);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && count > 1) onIndex(((index ?? 0) + 1) % count);
      if (e.key === 'ArrowLeft' && count > 1) onIndex(((index ?? 0) - 1 + count) % count);
    };
    const html = document.documentElement;
    const prev = { body: document.body.style.overflow, html: html.style.overflow };
    document.body.style.overflow = 'hidden';
    html.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev.body;
      html.style.overflow = prev.html;
    };
  }, [open, index, count, onClose, onIndex]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`${alt}, photo ${(index ?? 0) + 1} of ${count}`}
          className="fixed inset-0 z-[120] flex flex-col bg-black/92 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          // The viewer is portaled, but React still bubbles its events to the photo card; stop them here.
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-4 py-3 sm:px-6">
            <p className="font-mono text-xs tracking-[0.24em] text-foreground/60">
              {String((index ?? 0) + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
            </p>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close photo"
              className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-foreground/80 transition hover:bg-white/20 hover:text-gold"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div
            className="relative flex min-h-0 flex-1 items-center justify-center px-4 sm:px-16"
            onClick={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
            onPointerDown={(e) => {
              swipeFrom.current = e.clientX;
            }}
            onPointerUp={(e) => {
              const from = swipeFrom.current;
              swipeFrom.current = null;
              if (from == null || count < 2) return;
              const dx = e.clientX - from;
              if (Math.abs(dx) > 50) go((index ?? 0) + (dx < 0 ? 1 : -1));
            }}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.img
                key={index}
                src={parseFramedImage(photos[index ?? 0]).src}
                alt={alt}
                draggable={false}
                className="max-h-full max-w-full select-none rounded-lg object-contain shadow-[0_30px_80px_rgba(0,0,0,0.6)]"
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={{ duration: 0.2 }}
              />
            </AnimatePresence>

            {count > 1 ? (
              <>
                <button
                  type="button"
                  onClick={() => go((index ?? 0) - 1)}
                  aria-label="Previous photo"
                  className="absolute left-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-foreground/80 transition hover:bg-white/20 hover:text-gold sm:left-4"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => go((index ?? 0) + 1)}
                  aria-label="Next photo"
                  className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-foreground/80 transition hover:bg-white/20 hover:text-gold sm:right-4"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            ) : null}
          </div>

          {count > 1 ? (
            <div className="flex justify-center gap-2 px-4 py-4">
              {photos.map((url, i) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => onIndex(i)}
                  aria-label={`Show photo ${i + 1}`}
                  aria-pressed={i === index}
                  className={`vitrine-thumb h-12 w-12 bg-cover bg-center transition ${i === index ? 'vitrine-thumb-active' : 'opacity-50 hover:opacity-100'}`}
                  style={{ backgroundImage: `url(${parseFramedImage(url).src})` }}
                />
              ))}
            </div>
          ) : (
            <div className="h-4" />
          )}
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
