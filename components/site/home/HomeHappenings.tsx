import Link from 'next/link';
import { ArrowUpRight, CalendarDays, Clock, MapPin } from 'lucide-react';
import type { HomeEvent } from '@/lib/homeData';
import type { OpenConclaveLink } from '@/lib/conclaves';
import { ConclaveRegisterButton } from '@/components/site/conclave/ConclaveRegisterButton';
import { registerTarget } from '@/lib/conclaveTarget';
import { framedBackgroundStyle } from '@/lib/imageFraming';
import ConclaveSlide from './ConclaveSlide';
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

/** "What's happening": one board with upcoming events (featured next event + timeline). */
export default function HomeHappenings({ events, conclaves = [] }: { events: HomeEvent[]; conclaves?: OpenConclaveLink[] }) {
  // Conclaves already have their own card above, so their calendar entries would only repeat it here.
  const conclaveEventIds = new Set(conclaves.map((c) => c.event_id).filter(Boolean));
  const listed = events.filter((e) => !conclaveEventIds.has(e.id));
  const showEvents = listed.length > 0 || conclaves.length === 0;
  const [next, ...later] = listed;
  const targetFor = (url?: string) => {
    const c = url ? conclaves.find((x) => `/conclave/${x.slug}` === url) : undefined;
    return c ? registerTarget(c) : null;
  };
  const nextDate = next ? calendarDate(next.event_date) : null;
  const nextPhoto = next?.image_urls[0];

  return (
    <section id="feed" className="home-section scroll-mt-24" aria-labelledby="happenings-heading">
      <div className="home-container">
        <div className="reveal">
          <SectionHeading
            id="happenings-heading"
            eyebrow="What's happening"
            title="Life in the chapter."
            subtitle="Upcoming meetings, ceremonies and service projects of T. De Leon Chapter No. 47."
          />
        </div>

        {conclaves.map((c) => (
          <div key={c.id} className="reveal mt-12">
            <ConclaveSlide conclave={c} />
          </div>
        ))}

        {showEvents ? (
          <div className="reveal showcase-panel mt-12">
          {/* Upcoming events */}
          <div className="flex flex-col p-6 md:p-8">
            <ColumnHead label="Upcoming events" count={listed.length} href="/events" linkLabel="All events" />

            {next && nextDate ? (
              <>
                <div className={`mt-6 grid gap-5 ${nextPhoto ? 'md:grid-cols-[minmax(0,1fr)_18rem] md:items-start' : ''}`}>
                <article className="flex items-start gap-5">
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
                    {targetFor(next.register_url) ? (
                      <div className="mt-5">
                        <ConclaveRegisterButton target={targetFor(next.register_url)!} />
                      </div>
                    ) : null}
                  </div>
                </article>
                {nextPhoto ? (
                  <Link
                    href="/events"
                    className="block aspect-[4/3] rounded-2xl bg-black/40 bg-cover bg-center ring-1 ring-gold/25 transition hover:ring-gold/50"
                    style={framedBackgroundStyle(nextPhoto)}
                    aria-label={`${next.title} on the events page`}
                  />
                ) : null}
                </div>

                {later.length ? (
                  <ol className="event-timeline mt-7">
                    {later.map((event) => {
                      const date = calendarDate(event.event_date);
                      return (
                        <li key={event.id} className="relative flex items-baseline gap-4 py-2.5 pl-6 text-sm">
                          <span className="w-16 shrink-0 font-mono text-[0.7rem] uppercase tracking-[0.14em] text-gold/80">
                            {date ? `${monthFormatter.format(date)} ${date.getUTCDate()}` : event.event_date}
                          </span>
                          {event.image_urls[0] ? (
                            <span
                              className="h-8 w-8 shrink-0 self-center rounded-lg bg-black/40 bg-cover bg-center ring-1 ring-gold/25"
                              style={framedBackgroundStyle(event.image_urls[0])}
                              aria-hidden
                            />
                          ) : null}
                          <span className="truncate text-foreground/80">{event.title}</span>
                          {targetFor(event.register_url) ? (
                            <ConclaveRegisterButton
                              target={targetFor(event.register_url)!}
                              label="Register"
                              className="ml-auto inline-flex shrink-0 items-center text-xs font-semibold text-gold hover:underline"
                            />
                          ) : null}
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
          </div>
        ) : null}
      </div>
    </section>
  );
}
