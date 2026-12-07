'use client';

import Link from 'next/link';
import { ArrowUp, Mail, MapPin } from 'lucide-react';
import Logo from './Logo';
import { LODGE_ADDRESS, googleMapsLodgeUrl } from '@/lib/lodgeLocation';
import { useJoinUsModal } from './site/JoinUsModalContext';

const CONTACT_EMAIL = 'tdlpscdemolay@gmail.com';

const LINKS = [
  { label: 'Home', href: '/' },
  { label: 'About', href: '/about' },
  { label: 'Officers', href: '/officers' },
  { label: 'Events', href: '/events' },
  { label: 'Shop', href: '/shop' },
  { label: 'Contact', href: '/contact' },
] as const;

/** Site footer on a solid backdrop. */
export default function Footer() {
  const { open: openJoin } = useJoinUsModal();

  return (
    <footer className="relative z-10 border-t border-gold/15 bg-[var(--background)]">
      <div className="home-container pb-28 pt-14 md:py-20">
        <div className="grid gap-10 md:grid-cols-2 md:gap-12 lg:grid-cols-[1.4fr_0.8fr_1.2fr]">
          <div className="flex flex-col items-center text-center md:items-start md:text-left">
            <div className="flex flex-col items-center gap-3 md:flex-row">
              <Logo className="h-14 w-14 md:h-11 md:w-11" />
              <div>
                <p className="font-serif text-lg font-bold leading-tight text-foreground">T. De Leon Chapter No. 47</p>
                <p className="text-xs uppercase tracking-[0.2em] text-gold/80">Order of DeMolay</p>
              </div>
            </div>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-foreground/60 md:mt-6">
              Timeless Devotion, Lasting Camaraderie. Building character, leadership and brotherhood among the young men
              of Ilagan City, Isabela.
            </p>
          </div>

          {/* Phones: centered pill links. Larger screens: a plain list. */}
          <nav aria-label="Footer" className="text-center md:text-left">
            <p className="font-mono text-[0.68rem] uppercase tracking-[0.24em] text-gold/80">Explore</p>
            <ul className="mt-4 flex flex-wrap justify-center gap-2 text-sm md:mt-5 md:grid md:grid-cols-2 md:justify-start md:gap-x-6 md:gap-y-2.5 lg:grid-cols-1">
              {LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex rounded-full border border-gold/20 bg-white/[0.03] px-4 py-2 text-foreground/75 transition-colors hover:border-gold/50 hover:text-gold md:rounded-none md:border-0 md:bg-transparent md:p-0 md:text-foreground/65"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={openJoin}
                  className="inline-flex rounded-full bg-gradient-to-r from-gold to-amber-500 px-4 py-2 font-semibold text-black transition hover:brightness-110 md:rounded-none md:bg-none md:p-0 md:font-normal md:text-foreground/65 md:hover:text-gold"
                >
                  Join Us
                </button>
              </li>
            </ul>
          </nav>

          <div>
            <p className="text-center font-mono text-[0.68rem] uppercase tracking-[0.24em] text-gold/80 md:text-left">Visit</p>
            {/* Phones: tappable cards. Larger screens: plain icon lines. */}
            <ul className="mt-4 grid gap-2.5 text-sm text-foreground/70 md:mt-5 md:gap-4 md:text-foreground/65">
              <li>
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3 transition-colors hover:border-gold/40 hover:text-gold md:items-start md:rounded-none md:border-0 md:bg-transparent md:p-0"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold/10 md:h-auto md:w-auto md:bg-transparent">
                    <Mail className="h-4 w-4 text-gold/80 md:mt-0.5" aria-hidden />
                  </span>
                  <span className="min-w-0 break-words">{CONTACT_EMAIL}</span>
                </a>
              </li>
              <li>
                <a
                  href={googleMapsLodgeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3 leading-relaxed transition-colors hover:border-gold/40 hover:text-gold md:items-start md:rounded-none md:border-0 md:bg-transparent md:p-0"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold/10 md:h-auto md:w-auto md:bg-transparent">
                    <MapPin className="h-4 w-4 text-gold/80 md:mt-0.5" aria-hidden />
                  </span>
                  <span className="min-w-0">{LODGE_ADDRESS}</span>
                </a>
              </li>
            </ul>
          </div>

        </div>

        <div className="mt-10 flex flex-col-reverse items-center justify-between gap-5 border-t border-foreground/10 pt-6 sm:flex-row md:mt-14">
          <p className="text-center text-xs leading-relaxed text-foreground/50 sm:text-left">
            © {new Date().getFullYear()} T. De Leon Chapter No. 47
            <span className="hidden sm:inline"> · </span>
            <br className="sm:hidden" />
            Order of DeMolay. All rights reserved.
          </p>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="cta-ghost !px-4 !py-2 gap-2 text-xs uppercase tracking-[0.16em]"
          >
            Back to top
            <ArrowUp className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      </div>
    </footer>
  );
}
