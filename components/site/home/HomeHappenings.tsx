import Link from 'next/link';
import { ArrowUpRight, CalendarDays, Clock, MapPin, Newspaper } from 'lucide-react';
import { formatNewsDateLabel } from '@/lib/formatNewsDate';
import type { HomeEvent, HomeNews } from '@/lib/homeData';
import SectionHeading from './SectionHeading';

const monthFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
const longDateFormatter = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});

/** 'YYYY-MM-DD' parsed as a UTC calendar date so the day never shifts by timezone. */
function calendarDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatTime(value: string) {
  const [h, m] = value.split(':').map(Number);
  if (Number.isNaN(h)) return value;
  const hour = ((h + 11) % 12) + 1;
  return `${hour}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Column header inside the board: mono label, count and a gold link to the full page. */
function ColumnHead({ label, count, href, linkLabel }: { label: string; count: number; href: string; linkLabel: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
      <p className="flex items-center gap-2 font-mono text-[0.68rem] uppercase tracking-[0.24em] text-gold/85">
        {label}
        <span className="rounded-full bg-gold/10 px-2 py-0.5 text-[0.6rem] tracking-[0.1em] text-gold">{String(count).padStart(2, '0')}</span>
      </p>
      <Link href={href} className="inline-flex items-center gap-1.5 text-sm text-gold transition hover:text-amber-200">
        {linkLabel} <ArrowUpRight className="h-4 w-4" aria-hidden />
      </Link>
    </div>
  );
}

/** "What's happening": one board with upcoming events (featured next event + timeline) and the latest news. */
export default function HomeHappenings({ events, news }: { events: HomeEvent[]; news: HomeNews[] }) {
  const [next, ...later] = events;
  const nextDate = next ? calendarDate(next.event_date) : null;

  return (
    <section id="feed" className="home-section scroll-mt-24" aria-labelledby="happenings-heading">
      <div className="home-container">
        <div className="reveal">
          <SectionHeading
            id="happenings-heading"
            eyebrow="What's happening"
            title="Life in the chapter."
            subtitle="Upcoming events and the latest news from T. De Leon Chapter No. 47."
          />
        </div>

        <div className="reveal showcase-panel mt-12 grid lg:grid-cols-[1.1fr_auto_1fr]">
          {/* Upcoming events */}
          <div className="flex flex-col p-6 md:p-8">
            <ColumnHead label="Upcoming events" count={events.length} href="/events" linkLabel="All events" />

            {next && nextDate ? (
              <>
                <article className="mt-6 flex items-start gap-5">
                  <div className="countdown-block flex w-[4.75rem] shrink-0 flex-col items-center py-3">
                    <span className="font-mono text-[0.65rem] uppercase tracking-[0.22em] text-gold">{monthFormatter.format(nextDate)}</span>
                    <span className="mt-1 font-serif text-4xl font-bold leading-none text-foreground">{nextDate.getUTCDate()}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-mono text-[0.6rem] uppercase tracking-[0.24em] text-emerald-300/80">Next up</p>
                    <h3 className="mt-1 font-serif text-2xl font-bold leading-tight text-foreground md:text-[1.75rem]">{next.title}</h3>
                    <ul className="mt-3 flex flex-wrap gap-2 text-xs text-foreground/70">
                      <li className="event-chip">
                        <CalendarDays className="h-3.5 w-3.5 text-gold/80" aria-hidden />
                        {longDateFormatter.format(nextDate)}
                      </li>
                      {next.event_time ? (
                        <li className="event-chip">
                          <Clock className="h-3.5 w-3.5 text-gold/80" aria-hidden />
                          {formatTime(next.event_time)}
                        </li>
                      ) : null}
                      {next.location ? (
                        <li className="event-chip">
                          <MapPin className="h-3.5 w-3.5 text-gold/80" aria-hidden />
                          {next.location}
                        </li>
                      ) : null}
                    </ul>
                    {next.description ? (
                      <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-foreground/65">{next.description}</p>
                    ) : null}
                  </div>
                </article>

                {later.length ? (
                  <ol className="event-timeline mt-7">
                    {later.map((event) => {
                      const date = calendarDate(event.event_date);
                      return (
                        <li key={event.id} className="relative flex items-baseline gap-4 py-2.5 pl-6 text-sm">
                          <span className="w-16 shrink-0 font-mono text-[0.7rem] uppercase tracking-[0.14em] text-gold/80">
                            {date ? `${monthFormatter.format(date)} ${date.getUTCDate()}` : event.event_date}
                          </span>
                          <span className="truncate text-foreground/80">{event.title}</span>
                        </li>
                      );
                    })}
                  </ol>
                ) : null}
              </>
            ) : (
              <div className="flex flex-1 flex-col items-start justify-center py-8">
                <span className="countdown-block grid h-12 w-12 place-items-center">
                  <CalendarDays className="h-5 w-5 text-gold" aria-hidden />
                </span>
                <h3 className="font-serif mt-5 text-2xl font-bold text-foreground">No upcoming events yet.</h3>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-foreground/60">
                  New meetings, ceremonies and service projects are posted here first. Check back soon.
                </p>
                <Link href="/contact" className="cta-ghost mt-6 text-sm uppercase tracking-[0.18em]">
                  Contact us
                </Link>
              </div>
            )}
          </div>

          {/* Divider */}
          <div className="mx-6 h-px bg-gradient-to-r from-transparent via-gold/30 to-transparent lg:mx-0 lg:my-8 lg:h-auto lg:w-px lg:bg-gradient-to-b" aria-hidden />

          {/* Latest news */}
          <div className="flex flex-col p-6 md:p-8">
            <ColumnHead label="Latest news" count={news.length} href="/news" linkLabel="All news" />

            {news.length ? (
              <ul className="mt-2 divide-y divide-white/[0.06]">
                {news.map((item) => (
                  <li key={item.id}>
                    <Link href="/news" className="group flex gap-4 py-4">
                      <div className="vitrine-thumb relative h-20 w-20 shrink-0 overflow-hidden bg-gold/5">
                        {item.image_urls[0] ? (
                          // eslint-disable-next-line @next/next/no-img-element -- remote storage URLs
                          <img
                            src={item.image_urls[0]}
                            alt=""
                            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                            loading="lazy"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-gold/60">
                            <Newspaper className="h-6 w-6" aria-hidden />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 py-0.5">
                        <p className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-gold/75">
                          {formatNewsDateLabel(item.published_at)}
                        </p>
                        <h3 className="mt-1 line-clamp-2 font-semibold leading-snug text-foreground transition group-hover:text-gold">
                          {item.title}
                        </h3>
                        {item.summary ? (
                          <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-foreground/55">{item.summary}</p>
                        ) : null}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-1 flex-col items-start justify-center py-8">
                <span className="countdown-block grid h-12 w-12 place-items-center">
                  <Newspaper className="h-5 w-5 text-gold" aria-hidden />
                </span>
                <h3 className="font-serif mt-5 text-2xl font-bold text-foreground">News is on the way.</h3>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-foreground/60">
                  Chapter announcements and stories will appear here as soon as they are published.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
