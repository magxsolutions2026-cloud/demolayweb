'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, X } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { peso } from '@/components/site/fundraising/format';
import type { RegisterTarget } from '@/lib/conclaveTarget';
import { framedBackgroundStyle } from '@/lib/imageFraming';
import { ConclaveSignup } from './ConclaveSignup';

/** "Register now" button that opens the conclave sign-up form in a popup, like the fundraiser order popup. */
export function ConclaveRegisterButton({
  target,
  className = 'cta-primary btn-shine inline-flex w-fit text-sm uppercase tracking-[0.18em]',
  label = 'Register now',
  autoOpen = false,
}: {
  target: RegisterTarget;
  className?: string;
  label?: string;
  /** Open on first render (links arrive with ?register=1). */
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(autoOpen);
  // Portal only after hydration, so server and first client render match.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    const html = document.documentElement;
    const prev = { body: document.body.style.overflow, html: html.style.overflow };
    document.body.style.overflow = 'hidden';
    html.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev.body;
      html.style.overflow = prev.html;
    };
  }, [open]);

  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {label} <ArrowUpRight className="ml-2 h-4 w-4" aria-hidden />
      </button>
      {mounted
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <motion.div
                  className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
                >
                  <motion.div
                    role="dialog"
                    aria-modal="true"
                    aria-label={`Register for ${target.name}`}
                    className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-gold/25 bg-[#0f0b0d] shadow-2xl sm:max-w-lg sm:rounded-3xl"
                    initial={{ y: 40, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 40, opacity: 0 }}
                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
                      {target.imageUrl ? (
                        <span
                          className="h-12 w-12 shrink-0 rounded-xl bg-black/40 bg-cover bg-center ring-1 ring-white/10"
                          style={framedBackgroundStyle(target.imageUrl)}
                        />
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-serif font-bold text-foreground">{target.name}</p>
                        <p className="text-sm text-foreground/60">
                          {target.kindLabel} · <span className="font-semibold text-gold">{peso(target.fee)}</span> per delegate
                        </p>
                      </div>
                      <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="text-foreground/55 hover:text-gold">
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
                      <ConclaveSignup
                        bare
                        slug={target.slug}
                        fee={target.fee}
                        kindLabel={target.kindLabel}
                        paymentMethods={target.paymentMethods}
                        onDone={() => setOpen(false)}
                      />
                    </div>
                  </motion.div>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </>
  );
}
