'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { usePathname } from 'next/navigation';
import { ALL_NAV_ITEMS, isNavActive } from '@/components/admin/shell/nav';

/**
 * Intro block for console pages: lead line, meta chips and actions. The top bar already shows the page name,
 * so the title only shows here when it says something more (e.g. a greeting or a fundraiser name).
 * `kicker` is kept for callers but no longer shown.
 */
export function PageHeader({
  kicker,
  title,
  lead,
  meta,
  actions,
}: {
  kicker: string;
  title: string;
  lead?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  const pathname = usePathname();
  const navLabel = ALL_NAV_ITEMS.find((item) => isNavActive(item.href, pathname))?.label ?? '';
  const sameAsTopBar = !!navLabel && title.toLowerCase().startsWith(navLabel.toLowerCase().split(' ')[0]);
  void kicker;
  return (
    <motion.header
      className="cs-page-head"
      initial={reduce ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="cs-page-titles">
        {sameAsTopBar ? <h1 className="sr-only">{title}</h1> : <h1>{title}</h1>}
        {lead ? <p>{lead}</p> : null}
        {meta ? <div className="cs-page-meta">{meta}</div> : null}
      </div>
      {actions ? <div className="cs-page-actions">{actions}</div> : null}
    </motion.header>
  );
}
