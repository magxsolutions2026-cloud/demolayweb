import { Clock3, Landmark, MapPin } from 'lucide-react';

import EventsCalendarSection from '@/components/EventsCalendarSection';
import Eyebrow from '@/components/site/Eyebrow';
import { ConclaveRegisterButton } from '@/components/site/conclave/ConclaveRegisterButton';
import { LEVEL_LABEL, loadOpenConclaves, registerTarget, withRegisterUrls, type OpenConclaveLink, type RegisterTarget } from '@/lib/conclaves';
import { query } from '@/lib/db';
import { EVENT_CATEGORY_LABELS, EVENT_CATEGORY_STYLES, normalizeEventCategory, type EventCategory } from '@/lib/eventCategory';
import { formatSqlDate } from '@/lib/formatDb';
import { parseEventImages } from '@/lib/eventImages';
import { framedBackgroundStyle } from '@/lib/imageFraming';

/** Cached and refreshed in the background at most once a minute, so navigation is instant. */
export const revalidate = 60;

interface EventItem {
  id: number;
  title: string;
  event_date: string;
  event_time: string;
  location: string;
  description?: string;
  category?: string;
  image_urls?: string[];
  register_url?: string;
}

async function fetchEvents() {
  try {
    const rows = await query<Omit<EventItem, 'image_urls'> & { image_urls: unknown }>(
      'SELECT id, title, event_date, event_time, location, description, category, image_urls FROM events ORDER BY event_date ASC, id ASC',
    );
    return rows.map((e) => ({ ...e, image_urls: parseEventImages(e.image_urls) }));
  } catch {
    return [];
  }
}

export default async function EventsPage() {
  const [raw, openConclaves] = await Promise.all([fetchEvents(), loadOpenConclaves()]);
  const events = withRegisterUrls(
    raw.map((e) => ({
      ...e,
      event_date: formatSqlDate(e.event_date),
    })),
    openConclaves,
  );
  const todayKey = formatSqlDate(new Date());
  const upcomingEvents = events.filter((event) => event.event_date >= todayKey);
  const nextEvent = upcomingEvents[0] ?? null;
  const monthPrefix = todayKey.slice(0, 7);
  const thisMonthCount = upcomingEvents.filter((event) => event.event_date.startsWith(monthPrefix)).length;

  return (
    <main className="relative overflow-hidden pb-20 pt-28 md:pt-36">
      <div className="pointer-events-none absolute -left-40 top-10 h-96 w-96 rounded-full bg-maroon/30 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -right-40 top-[28rem] h-96 w-96 rounded-full bg-gold/10 blur-3xl" aria-hidden />

      <div className="home-container relative">
        <header className="reveal flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <Eyebrow>Chapter calendar</Eyebrow>
            <h1 className="font-serif mt-4 text-4xl font-bold leading-[1.05] tracking-tight md:text-6xl">Events</h1>
            <p className="mt-4 text-lg leading-relaxed text-foreground/65">
              Meetings, ceremonies and service projects of T. De Leon Chapter.
            </p>
          </div>
          <ul className="flex flex-wrap gap-2" aria-label="Event categories">
            {(Object.keys(EVENT_CATEGORY_LABELS) as EventCategory[]).map((category) => (
              <li
                key={category}
                className="inline-flex items-center gap-2 rounded-full border border-gold/25 bg-black/30 px-3 py-1.5 font-mono text-[0.65rem] uppercase tracking-[0.18em] text-foreground/75"
              >
                <span className={`h-2 w-2 rounded-full ${EVENT_CATEGORY_STYLES[category].dot} ${EVENT_CATEGORY_STYLES[category].glow}`} />
                {EVENT_CATEGORY_LABELS[category]}
              </li>
            ))}
          </ul>
        </header>

        {openConclaves.some((c) => c.registration_open) ? (
          <ConclaveRegistrations conclaves={openConclaves.filter((c) => c.registration_open)} />
        ) : null}

        {nextEvent ? (
          <NextEventCard
            event={nextEvent}
            todayKey={todayKey}
            target={(() => {
              const c = openConclaves.find((x) => x.registration_open && `/conclave/${x.slug}` === nextEvent.register_url);
              return c ? registerTarget(c) : null;
            })()}
          />
        ) : (
          <div className="reveal glass mt-12 rounded-3xl px-6 py-8 md:px-8">
            <Eyebrow>Next event</Eyebrow>
            <p className="font-serif mt-3 text-2xl font-bold">No upcoming events yet.</p>
            <p className="mt-2 text-foreground/60">Check back soon. New chapter activities are posted here first.</p>
          </div>
        )}

        <dl className="reveal mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-gold/20 bg-gold/15">
          <Stat value={upcomingEvents.length} label="Upcoming" />
          <Stat value={thisMonthCount} label="This month" />
        </dl>
      </div>

      <div className="mt-10">
        <EventsCalendarSection events={events} hideIntro />
      </div>
    </main>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="bg-[rgba(10,10,10,0.85)] px-6 py-5 text-center">
      <dt className="sr-only">{label}</dt>
      <dd className="font-serif text-2xl font-bold text-gold md:text-3xl">{value}</dd>
      <dd className="mt-1 text-xs uppercase tracking-[0.18em] text-foreground/55">{label}</dd>
    </div>
  );
}

function daysUntil(dateKey: string, todayKey: string) {
  const toUtc = (key: string) => Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));
  return Math.round((toUtc(dateKey) - toUtc(todayKey)) / 86_400_000);
}

function NextEventCard({ event, todayKey, target }: { event: EventItem; todayKey: string; target: RegisterTarget | null }) {
  const [year, month, day] = event.event_date.slice(0, 10).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const monthLabel = date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  const weekday = date.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  const days = daysUntil(event.event_date, todayKey);
  const when = days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
  const category = normalizeEventCategory(event.category);
  const photo = event.image_urls?.[0];

  return (
    <article className="reveal glass mt-12 overflow-hidden rounded-3xl" aria-label="Next event">
      <div className={`grid ${photo ? 'md:grid-cols-[13rem_1fr_16rem]' : 'md:grid-cols-[13rem_1fr]'}`}>
        <div className="flex flex-row items-center justify-center gap-4 border-b border-gold/20 bg-gradient-to-br from-maroon/70 to-[rgba(10,10,10,0.9)] px-6 py-6 md:flex-col md:gap-1 md:border-b-0 md:border-r md:py-10">
          <span className="font-mono text-sm uppercase tracking-[0.3em] text-gold">{monthLabel}</span>
          <span className="font-serif text-6xl font-bold leading-none text-white md:text-7xl">{day}</span>
          <span className="text-sm text-foreground/60">{weekday}</span>
        </div>
        <div className="flex flex-col gap-4 p-6 md:p-10">
          <div className="flex flex-wrap items-center gap-3">
            <Eyebrow>Next event</Eyebrow>
            <span className="rounded-full border border-gold/40 bg-gold/15 px-3 py-1 text-xs font-semibold text-gold">{when}</span>
            <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] ${EVENT_CATEGORY_STYLES[category].tag}`}>
              {EVENT_CATEGORY_LABELS[category]}
            </span>
          </div>
          <h2 className="font-serif text-2xl font-bold leading-tight md:text-4xl">{event.title}</h2>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-foreground/70">
            <span className="inline-flex items-center gap-2">
              <Clock3 className="h-4 w-4 text-gold" aria-hidden />
              {event.event_time?.trim() || 'Time to be announced'}
            </span>
            {event.location ? (
              <span className="inline-flex items-center gap-2">
                <MapPin className="h-4 w-4 text-gold" aria-hidden />
                {event.location}
              </span>
            ) : null}
          </div>
          {event.description ? <p className="line-clamp-2 max-w-2xl leading-relaxed text-foreground/60">{event.description}</p> : null}
          {target ? <ConclaveRegisterButton target={target} /> : null}
        </div>
        {photo ? (
          <span
            className="block h-56 border-t border-gold/20 bg-black/40 bg-cover bg-center md:h-auto md:border-l md:border-t-0"
            style={framedBackgroundStyle(photo)}
            aria-hidden
          />
        ) : null}
      </div>
    </article>
  );
}

const shortDay = (ymd: string) =>
  new Date(`${ymd.slice(0, 10)}T00:00:00`).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' });

/** Conclaves the chapter hosts that are taking online sign-ups, so visiting chapters find the form. */
function ConclaveRegistrations({ conclaves }: { conclaves: OpenConclaveLink[] }) {
  return (
    <section className="reveal mt-12 grid gap-3" aria-label="Conclave registration">
      {conclaves.map((c) => (
        <div
          key={c.id}
          className="glass flex flex-col gap-4 rounded-3xl border border-gold/30 p-6 transition hover:border-gold/60 sm:flex-row sm:items-center md:p-8"
        >
          {c.image_url ? (
            <span
              className="block h-40 w-full shrink-0 rounded-2xl bg-black/40 bg-cover bg-center ring-1 ring-gold/40 sm:h-28 sm:w-40"
              style={framedBackgroundStyle(c.image_url)}
              aria-hidden
            />
          ) : (
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-maroon/60 ring-1 ring-gold/40">
              <Landmark className="h-7 w-7 text-gold" aria-hidden />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block font-mono text-[0.65rem] uppercase tracking-[0.22em] text-gold/80">
              Registration open · {LEVEL_LABEL[c.level]}
            </span>
            <span className="mt-1 block font-serif text-2xl font-bold leading-tight">{c.name}</span>
            <span className="mt-1 block text-sm text-foreground/65">
              {shortDay(c.start_date)}
              {c.venue ? ` · ${c.venue}` : ''}
            </span>
          </span>
          <ConclaveRegisterButton target={registerTarget(c)} className="cta-primary btn-shine inline-flex w-fit shrink-0 text-sm uppercase tracking-[0.18em]" />
        </div>
      ))}
    </section>
  );
}
