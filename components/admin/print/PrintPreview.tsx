'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { Download, Minus, Plus, Printer, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BRAND_SPONSOR, BRAND_TITLE } from '@/lib/brand';

const ZOOMS = [0.6, 0.75, 0.9, 1, 1.15, 1.3];

/**
 * Shared full-screen print preview: a glass control bar (title, page controls, zoom, Print, PDF, close)
 * over a live A4 sheet on a gold grid. Printing uses the browser dialog and prints only the sheet.
 * Styles live in admin-theme.css under `.pp-*`. Mount it only while open.
 */
export function PrintPreview({
  title,
  kicker = 'Print preview',
  onClose,
  controls,
  onPdf,
  pdfBusy,
  canPrint = true,
  pageMargin = '12mm',
  footer,
  children,
}: {
  title: string;
  kicker?: string;
  onClose: () => void;
  /** Filters and options shown in the bar. */
  controls?: React.ReactNode;
  /** Shows a PDF button when given. */
  onPdf?: () => void;
  pdfBusy?: boolean;
  canPrint?: boolean;
  pageMargin?: string;
  /** Short line under the sheet (screen only), e.g. a record count. */
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  const [zoom, setZoom] = useState(3);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return createPortal(
    <motion.div
      className="pp-root"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25 }}
    >
      <style>{`@page { size: A4; margin: ${pageMargin}; }`}</style>

      <div className="pp-bar">
        <div className="pp-title">
          <span className="pp-kicker">{kicker}</span>
          <h2>{title}</h2>
        </div>
        {controls ? <div className="pp-controls">{controls}</div> : null}
        <div className="pp-actions">
          <div className="pp-zoom" aria-label="Zoom">
            <button type="button" onClick={() => setZoom((z) => z - 1)} disabled={zoom === 0} aria-label="Zoom out">
              <Minus />
            </button>
            <span>{Math.round(ZOOMS[zoom] * 100)}%</span>
            <button type="button" onClick={() => setZoom((z) => z + 1)} disabled={zoom === ZOOMS.length - 1} aria-label="Zoom in">
              <Plus />
            </button>
          </div>
          {onPdf ? (
            <button type="button" className="cs-btn cs-btn-ghost cs-btn-sm" onClick={onPdf} disabled={!canPrint || pdfBusy}>
              <Download /> {pdfBusy ? 'Building…' : 'PDF'}
            </button>
          ) : null}
          <button type="button" className="cs-btn cs-btn-primary cs-btn-sm" onClick={() => window.print()} disabled={!canPrint}>
            <Printer /> Print
          </button>
          <button type="button" className="pp-close" onClick={onClose} aria-label="Close print preview">
            <X />
          </button>
        </div>
      </div>

      <div className="pp-stage">
        <motion.div
          className="pp-sheet-wrap"
          style={{ zoom: ZOOMS[zoom] }}
          initial={reduce ? false : { opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <article className="pp-sheet font-serif">{children}</article>
          <div className="pp-meta">
            <span>A4 · Portrait</span>
            <span>{footer ?? 'Esc to close'}</span>
          </div>
        </motion.div>
      </div>
    </motion.div>,
    document.body,
  );
}

/** Chapter letterhead used on every printed sheet. */
export function PrintLetterhead() {
  return (
    <>
      <header className="flex items-center justify-between gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="" className="h-[4.6rem] w-[4.6rem] object-contain" />
        <div className="text-center font-serif">
          <p className="text-[1.4rem] font-bold leading-tight text-[#730e1b]">{BRAND_TITLE}</p>
          <p className="mt-1 text-[13px] italic text-[#282828]">{BRAND_SPONSOR}</p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/isabela-masonic-lodge-60-logo.jpg" alt="" className="h-[4.6rem] w-[4.6rem] object-contain" />
      </header>
      <div className="mt-4 border-t-2 border-[#730e1b]" />
      <div className="mt-[3px] border-t border-[#d4af37]" />
    </>
  );
}
