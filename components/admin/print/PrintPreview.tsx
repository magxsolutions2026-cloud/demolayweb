'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, Download, ExternalLink, FileText, LoaderCircle, Printer, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PdfPages } from './PdfPages';
import type { BuiltPdf } from './pdfKit';

/** Result of one build; it is stale (still loading) while its `key` differs from the current buildKey. */
type Built = { key: string } & ({ status: 'error'; message: string } | { status: 'ready'; url: string; pdf: BuiltPdf });

/**
 * Print preview dialog (same flow as the dispatch app): builds the real PDF, shows it in the browser's
 * PDF viewer, and offers Print, Download and Open in new tab. What you see is exactly what prints.
 * `buildKey` changes whenever the options behind `build` change, so the PDF is rebuilt.
 * Styles live in admin-theme.css under `.pp-*`. Mount it only while open.
 */
export function PrintPreview({
  title,
  subtitle,
  build,
  buildKey = '',
  controls,
  onClose,
}: {
  title: string;
  subtitle?: string;
  build: () => Promise<BuiltPdf>;
  buildKey?: string;
  /** Filters and options, shown in a row under the header. */
  controls?: React.ReactNode;
  onClose: () => void;
}) {
  const reduce = useReducedMotion();
  // Phones and tablets can't show a PDF in an iframe, so draw the pages ourselves there.
  const [inlinePdf] = useState(
    () => typeof window !== 'undefined' && navigator.pdfViewerEnabled !== false && !window.matchMedia('(pointer: coarse)').matches,
  );
  const [built, setBuilt] = useState<Built | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const buildRef = useRef(build);
  const closeRef = useRef(onClose);
  useEffect(() => {
    buildRef.current = build;
    closeRef.current = onClose;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let url = '';
    buildRef
      .current()
      .then((pdf) => {
        if (cancelled) return;
        url = URL.createObjectURL(pdf.blob);
        setBuilt({ key: buildKey, status: 'ready', url, pdf });
      })
      .catch((err: unknown) => {
        console.error(err);
        if (!cancelled) setBuilt({ key: buildKey, status: 'error', message: err instanceof Error ? err.message : 'Something went wrong.' });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [buildKey]);

  const current = built?.key === buildKey ? built : null;
  const ready = current?.status === 'ready' ? current : null;

  const print = () => {
    if (!ready) return;
    if (!inlinePdf) {
      window.open(ready.url, '_blank', 'noopener');
      return;
    }
    try {
      frameRef.current?.contentWindow?.focus();
      frameRef.current?.contentWindow?.print();
    } catch {
      window.open(ready.url, '_blank', 'noopener');
    }
  };

  const download = () => {
    if (!ready) return;
    const a = document.createElement('a');
    a.href = ready.url;
    a.download = ready.pdf.name;
    a.click();
  };

  return createPortal(
    <div className="pp-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div
        className="pp-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pp-title"
        initial={reduce ? false : { opacity: 0, y: 10, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="pp-head">
          <span className="pp-chip-icon">
            <FileText />
          </span>
          <div className="pp-heading">
            <h2 id="pp-title">{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <div className="pp-tools">
            <button type="button" className="cs-btn cs-btn-primary cs-btn-sm" onClick={print} disabled={!ready}>
              <Printer /> <span>Print</span>
            </button>
            <button type="button" className="cs-btn cs-btn-ghost cs-btn-sm" onClick={download} disabled={!ready}>
              <Download /> <span>Download</span>
            </button>
            <a
              className="cs-btn cs-btn-ghost cs-btn-sm"
              href={ready?.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!ready}
              onClick={(e) => !ready && e.preventDefault()}
            >
              <ExternalLink /> <span>Open in new tab</span>
            </a>
            <button type="button" className="pp-close" onClick={onClose} aria-label="Close preview">
              <X />
            </button>
          </div>
        </div>

        {controls ? <div className="pp-filters">{controls}</div> : null}

        {ready && !inlinePdf ? (
          <PdfPages blob={ready.pdf.blob} title={title} />
        ) : ready ? (
          <iframe ref={frameRef} className="pp-frame" title={title} src={ready.url} />
        ) : (
          <div className="pp-status" role="status">
            {current?.status === 'error' ? (
              <div className="pp-empty">
                <span className="pp-chip-icon is-danger">
                  <AlertCircle />
                </span>
                <h3>Could not generate the report</h3>
                <p>{current.message}</p>
              </div>
            ) : (
              <span className="pp-loading">
                <LoaderCircle /> Generating report…
              </span>
            )}
          </div>
        )}
      </motion.div>
    </div>,
    document.body,
  );
}
