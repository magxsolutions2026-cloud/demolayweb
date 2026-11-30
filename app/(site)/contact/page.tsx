import { ArrowUpRight, Mail, MapPin, UserPlus } from 'lucide-react';

import LodgeMap from '@/components/LodgeMap';
import Eyebrow from '@/components/site/Eyebrow';
import JoinButton from '@/components/site/home/JoinButton';
import { LODGE_ADDRESS, googleMapsLodgeUrl, googleStreetViewOpenUrl } from '@/lib/lodgeLocation';

const CHAPTER_EMAIL = 'tdeleonchapter47@gmail.com';
const CHAPTER_FACEBOOK = 'https://www.facebook.com/T.DeLeonChapterIOD';

/** Facebook "f" mark (lucide has no brand icons). */
function FacebookIcon({ className }: { className?: string; 'aria-hidden'?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.3H8v3h2.5V21h3Z" />
    </svg>
  );
}

const linkClass = 'inline-flex items-center gap-1 text-sm font-medium text-gold transition hover:text-amber-200';

export default function ContactPage() {
  return (
    <main className="relative overflow-hidden pb-24 pt-28 md:pt-36">
      <div className="pointer-events-none absolute -left-40 top-10 h-96 w-96 rounded-full bg-maroon/30 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -right-40 top-[32rem] h-96 w-96 rounded-full bg-gold/10 blur-3xl" aria-hidden />

      <div className="home-container relative">
        <header className="reveal max-w-3xl">
          <Eyebrow>Contact</Eyebrow>
          <h1 className="font-serif mt-4 text-4xl font-bold leading-[1.05] tracking-tight md:text-6xl">Reach the chapter.</h1>
          <p className="mt-4 text-lg leading-relaxed text-foreground/65">
            Membership questions, visit requests and event inquiries. Email us or message us on Facebook.
          </p>
        </header>

        <div className="mt-12 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          <ContactCard icon={Mail} title="Email us">
            <p className="break-all text-foreground/80">{CHAPTER_EMAIL}</p>
            <a href={`mailto:${CHAPTER_EMAIL}`} className={linkClass}>
              Send an email <ArrowUpRight className="h-4 w-4" aria-hidden />
            </a>
          </ContactCard>

          <ContactCard icon={FacebookIcon} title="Facebook">
            <p className="text-foreground/80">Follow the chapter for news and events, or send us a message.</p>
            <a href={CHAPTER_FACEBOOK} target="_blank" rel="noopener noreferrer" className={linkClass}>
              Visit our page <ArrowUpRight className="h-4 w-4" aria-hidden />
            </a>
          </ContactCard>

          <ContactCard icon={MapPin} title="Visit the lodge">
            <p className="text-foreground/80">{LODGE_ADDRESS}</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <a href={googleMapsLodgeUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
                Google Maps <ArrowUpRight className="h-4 w-4" aria-hidden />
              </a>
              <a href={googleStreetViewOpenUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
                Street View <ArrowUpRight className="h-4 w-4" aria-hidden />
              </a>
            </div>
          </ContactCard>

          <ContactCard icon={UserPlus} title="Join DeMolay">
            <p className="text-foreground/80">Open to young men ages 12 to 21. Send your petition online.</p>
            <div>
              <JoinButton />
            </div>
          </ContactCard>
        </div>

        <section className="reveal mt-12 overflow-hidden rounded-3xl border border-gold/30 bg-[rgba(10,10,10,0.6)] shadow-[0_24px_60px_rgba(0,0,0,0.5)]" aria-label="Map to the lodge">
          <div className="flex items-center justify-between gap-4 border-b border-gold/20 px-5 py-4 md:px-6">
            <div>
              <p className="font-serif text-lg font-bold">Isabela Masonic Lodge No. 60</p>
              <p className="text-sm text-foreground/55">Rizal St, Ilagan City, Isabela · where the chapter meets</p>
            </div>
            <MapPin className="hidden h-6 w-6 shrink-0 text-gold sm:block" aria-hidden />
          </div>
          <div className="flex h-[26rem] p-2 md:h-[30rem]">
            <LodgeMap />
          </div>
        </section>

        <section className="reveal mt-12 rounded-3xl border border-gold/25 bg-gradient-to-br from-maroon/60 via-[rgba(10,10,10,0.9)] to-[rgba(10,10,10,0.9)] px-8 py-10 text-center md:px-12">
          <h2 className="font-serif text-2xl font-bold md:text-3xl">Parents and guardians are welcome.</h2>
          <p className="mx-auto mt-3 max-w-xl text-foreground/70">
            Have questions before your son petitions? Email us and a chapter advisor will get back to you.
          </p>
        </section>
      </div>
    </main>
  );
}

function ContactCard({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <article className="reveal glass flex flex-col gap-4 rounded-3xl p-6 transition duration-300 hover:-translate-y-1 md:p-7">
      <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-gold/30 bg-gold/10 text-gold">
        <Icon className="h-6 w-6" aria-hidden />
      </span>
      <h2 className="font-serif text-xl font-bold">{title}</h2>
      {children}
    </article>
  );
}
