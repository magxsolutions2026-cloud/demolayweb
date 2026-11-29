import Image from 'next/image';
import Link from 'next/link';
import { HeartHandshake, ScrollText, Users } from 'lucide-react';

import JoinButton from '@/components/site/home/JoinButton';
import { query } from '@/lib/db';

/** Cached and refreshed in the background at most once a minute, so navigation is instant. */
export const revalidate = 60;

const LEGACY_ABOUT_TEXT =
  'We are young men committed to the seven Cardinal Virtues: Filial love, Reverence for sacred things, Courtesy, Comradeship, Fidelity, Cleanness, and Patriotism. Our chapter meets regularly for ritual, service projects, and leadership development. Whether you are exploring membership or reconnecting with DeMolay, you will find a welcoming circle rooted in Masonic tradition and modern purpose.';

const DEFAULT_ABOUT_TEXT =
  'T. De Leon Chapter No. 47 is a place where young men learn discipline, leadership, and service through real chapter life. We focus on teamwork, character, and responsibility — from meetings and service projects to mentoring and public community work. If you are new to DeMolay or coming back to reconnect, you will find a chapter that values respect, purpose, and brotherhood in action.';

const STATS = [
  { value: '1986', label: 'Chartered' },
  { value: 'No. 47', label: 'Chapter' },
  { value: 'Ilagan', label: 'City, Isabela' },
  { value: '7', label: 'Cardinal Virtues' },
] as const;

/** Chapter history, from the chapter notes, told as a timeline. */
const TIMELINE = [
  {
    date: '1985',
    title: 'A sponsor steps forward',
    text: 'Dr. Ogyidio De Leon sponsored the creation of a DeMolay chapter in the City of Ilagan, Isabela, and gave cash assistance to its first members.',
  },
  {
    date: 'In gratitude',
    title: 'Named for Teodoro De Leon',
    text: 'As a debt of gratitude, the young men named the chapter after his beloved father, Teodoro De Leon. That is the "T." in T. De Leon.',
  },
  {
    date: 'Sep 21, 1986',
    title: 'The chapter is established',
    text: 'T. De Leon Chapter, Order of DeMolay, was formally established, and held its first public installation in Ilagan that same year.',
  },
  {
    date: 'Every year since',
    title: 'The tradition continues',
    text: 'A new set of officers has been installed every year, carrying the chapter forward one term at a time.',
  },
] as const;

const PILLARS = [
  { icon: ScrollText, title: 'Ritual & meetings', text: 'Regular meetings and degree work that teach discipline, order and respect.' },
  { icon: HeartHandshake, title: 'Service', text: 'Community projects that put the Cardinal Virtues into action in Ilagan and beyond.' },
  { icon: Users, title: 'Leadership', text: 'Every member gets real responsibility, from running meetings to leading projects.' },
] as const;

const BROTHER_SPOTLIGHT = {
  name: 'Mark Angelo H. Guillermo',
  role: 'Brother and Chapter Systems Developer',
  summary:
    'Mark Angelo H. Guillermo helps the chapter move forward by translating day-to-day needs into reliable tools and clear processes.',
  details: [
    'He focuses on making information easier to manage, keeping chapter updates organized, and turning ideas into features the officers can use.',
    'His service shows that brotherhood is not only seen in ceremonies, but also in the quiet work that makes chapter life smoother for everyone.',
  ],
};

async function fetchAbout() {
  try {
    const rows = await query<{ section: string; content: string }>(
      "SELECT section, content FROM landing_content WHERE section = 'about'",
    );
    const row = Array.isArray(rows) && rows[0] ? rows[0] : null;
    if (!row) return { text: '' };
    const parsed = JSON.parse(row.content) as { text?: string };
    return { text: parsed.text || '' };
  } catch {
    return { text: '' };
  }
}

export default async function AboutPage() {
  const about = await fetchAbout();
  const rawText = about.text?.trim() || '';
  const text =
    !rawText || rawText === LEGACY_ABOUT_TEXT
      ? DEFAULT_ABOUT_TEXT
      : rawText;

  const nameParts = BROTHER_SPOTLIGHT.name.split(' ');
  const initials = `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`;

  return (
    <main className="relative overflow-hidden pb-24 pt-28 md:pt-36">
      <div className="pointer-events-none absolute -left-40 top-10 h-96 w-96 rounded-full bg-maroon/30 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -right-40 top-[40rem] h-96 w-96 rounded-full bg-gold/10 blur-3xl" aria-hidden />

      <div className="home-container relative">
        {/* Hero */}
        <section className="grid items-center gap-12 lg:grid-cols-[1.2fr_1fr]" aria-labelledby="about-heading">
          <div className="reveal">
            <Eyebrow>About the chapter</Eyebrow>
            <h1 id="about-heading" className="font-serif mt-4 text-4xl font-bold leading-[1.05] tracking-tight md:text-6xl">
              Brotherhood in Ilagan
              <span className="block text-gold">since 1986.</span>
            </h1>
            <p className="mt-6 max-w-xl whitespace-pre-wrap text-lg leading-relaxed text-foreground/75">{text}</p>
          </div>

          <div className="reveal glass rounded-3xl p-8 text-center">
            <div className="flex items-center justify-center gap-6">
              <Image src="/icon-192.png" alt="Order of DeMolay emblem" width={112} height={112} className="h-24 w-24 rounded-full md:h-28 md:w-28" />
              <span className="h-16 w-px bg-gold/30" aria-hidden />
              <Image src="/isabela-masonic-lodge-60-logo.jpg" alt="Isabela Masonic Lodge No. 60 seal" width={112} height={112} className="h-24 w-24 rounded-full object-cover md:h-28 md:w-28" />
            </div>
            <p className="font-serif mt-6 text-lg font-bold">T. De Leon Chapter, Order of DeMolay</p>
            <p className="mt-2 text-sm leading-relaxed text-foreground/60">
              Sponsored by Isabela Masonic Lodge No. 60
              <br />
              of Free and Accepted Masons
            </p>
          </div>
        </section>

        {/* Stats */}
        <dl className="reveal mt-16 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-gold/20 bg-gold/15 md:grid-cols-4">
          {STATS.map((stat) => (
            <div key={stat.label} className="bg-[rgba(10,10,10,0.85)] px-6 py-6 text-center">
              <dt className="sr-only">{stat.label}</dt>
              <dd className="font-serif text-2xl font-bold text-gold md:text-3xl">{stat.value}</dd>
              <dd className="mt-1 text-xs uppercase tracking-[0.18em] text-foreground/55">{stat.label}</dd>
            </div>
          ))}
        </dl>

        {/* History */}
        <section className="mt-24 grid gap-12 lg:grid-cols-[1fr_1.4fr]" aria-labelledby="history-heading">
          <div className="reveal lg:sticky lg:top-32 lg:self-start">
            <Eyebrow>Our history</Eyebrow>
            <h2 id="history-heading" className="font-serif mt-4 text-3xl font-bold leading-tight md:text-5xl">
              Why we are called T. De Leon
            </h2>
            <blockquote className="mt-8 border-l-2 border-gold pl-5 text-base italic leading-relaxed text-foreground/70">
              The chapter carries the name of Teodoro De Leon, in honor of the man whose son made it possible.
            </blockquote>
          </div>

          <ol className="relative space-y-10 border-l border-gold/25 pl-8">
            {TIMELINE.map((item) => (
              <li key={item.title} className="reveal relative">
                <span className="absolute -left-[2.4rem] top-1.5 h-3.5 w-3.5 rounded-full border-2 border-gold bg-background shadow-[0_0_12px_#d4af37]" aria-hidden />
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-gold/85">{item.date}</p>
                <h3 className="font-serif mt-2 text-xl font-bold">{item.title}</h3>
                <p className="mt-2 leading-relaxed text-foreground/70">{item.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* What we do */}
        <section className="mt-24" aria-labelledby="pillars-heading">
          <div className="reveal">
            <Eyebrow>What we do</Eyebrow>
            <h2 id="pillars-heading" className="font-serif mt-4 text-3xl font-bold leading-tight md:text-5xl">
              Chapter life, in three parts.
            </h2>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {PILLARS.map(({ icon: Icon, title, text: body }) => (
              <article key={title} className="virtue-plate reveal !min-h-0">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-gold/30 bg-gold/10 text-gold">
                  <Icon className="h-6 w-6" aria-hidden />
                </span>
                <h3 className="font-serif mt-6 text-lg font-bold text-white">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/65">{body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Brother spotlight */}
        <section className="reveal glass mt-24 rounded-3xl p-8 md:p-12" aria-labelledby="spotlight-heading">
          <div className="flex flex-col gap-8 md:flex-row md:items-center">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-2 border-gold/60 bg-maroon font-serif text-3xl font-bold text-gold shadow-[0_0_30px_rgba(212,175,55,0.25)]">
              {initials}
            </div>
            <div>
              <Eyebrow>Brother in service</Eyebrow>
              <h2 id="spotlight-heading" className="font-serif mt-3 text-2xl font-bold md:text-3xl">
                {BROTHER_SPOTLIGHT.name}
              </h2>
              <p className="mt-1 text-sm uppercase tracking-[0.16em] text-foreground/55">{BROTHER_SPOTLIGHT.role}</p>
              <p className="mt-5 text-lg leading-relaxed text-foreground/85">{BROTHER_SPOTLIGHT.summary}</p>
              <div className="mt-3 space-y-3 leading-relaxed text-foreground/65">
                {BROTHER_SPOTLIGHT.details.map((detail) => (
                  <p key={detail}>{detail}</p>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Call to action */}
        <section className="reveal mt-24 rounded-3xl border border-gold/25 bg-gradient-to-br from-maroon/60 via-[rgba(10,10,10,0.9)] to-[rgba(10,10,10,0.9)] px-8 py-12 text-center md:px-12 md:py-16">
          <h2 className="font-serif text-3xl font-bold md:text-4xl">Become part of the story.</h2>
          <p className="mx-auto mt-4 max-w-lg text-foreground/70">
            Open to young men ages 12 to 21. Parents and guardians are welcome to ask us anything first.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <JoinButton />
            <Link href="/contact" className="cta-ghost text-sm uppercase tracking-[0.18em]">
              Ask a question
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="inline-flex items-center gap-2 font-mono text-[0.68rem] uppercase tracking-[0.24em] text-gold/85 md:text-xs">
      <span className="h-1.5 w-1.5 rounded-full bg-gold shadow-[0_0_8px_#d4af37]" aria-hidden />
      {children}
    </p>
  );
}
