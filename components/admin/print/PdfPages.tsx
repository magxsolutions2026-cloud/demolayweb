'use client';

import { LoaderCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

/**
 * Draws every page of a PDF onto canvases with pdf.js. Used on phones and tablets, whose browsers
 * cannot show a PDF inside an iframe. Pages fit the container width and redraw when it resizes.
 */
export function PdfPages({ blob, title }: { blob: Blob; title: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const ro = new ResizeObserver(() => setWidth(Math.round(box.clientWidth)));
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const box = boxRef.current;
    if (!box || !width) return;
    let cancelled = false;
    let destroy: (() => void) | undefined;

    (async () => {
      const pdfjs = await import('pdfjs-dist');
      if (!pdfjs.GlobalWorkerOptions.workerPort) {
        pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url), {
          type: 'module',
        });
      }
      const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
      destroy = () => void task.destroy();
      const doc = await task.promise;
      if (cancelled) return;

      const pages = box.querySelector('.pp-pages-list');
      if (!pages) return;
      const canvases: HTMLCanvasElement[] = [];
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const cssWidth = Math.max(width - 24, 200);

      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: (cssWidth / base.width) * dpr });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${cssWidth}px`;
        canvas.setAttribute('aria-label', `${title}, page ${n} of ${doc.numPages}`);
        await page.render({ canvas, viewport }).promise;
        if (cancelled) return;
        canvases.push(canvas);
      }
      pages.replaceChildren(...canvases);
      setState('ready');
    })().catch((err: unknown) => {
      if (cancelled) return;
      console.error(err);
      setState('error');
    });

    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [blob, width, title]);

  return (
    <div ref={boxRef} className="pp-pages">
      {state === 'loading' ? (
        <span className="pp-loading pp-pages-status">
          <LoaderCircle /> Rendering pages…
        </span>
      ) : null}
      {state === 'error' ? <p className="pp-note pp-pages-status">Could not show the preview. Use Download or Open in new tab.</p> : null}
      <div className="pp-pages-list" />
    </div>
  );
}
