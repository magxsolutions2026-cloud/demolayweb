'use client';

import { ChevronLeft, ChevronRight, Clock, MapPin } from 'lucide-react';
import Link from 'next/link';
import { useRef } from 'react';
import { ADMIN_BASE } from '@/components/admin/shell/nav';
import type { EventItem } from '@/components/admin/types';
import { formatSqlDate } from '@/lib/formatDb';

/** Horizontal row of upcoming events; the next one is the highlighted card. */
export function EventCarousel({ events }: { events: EventItem[] }) {
  const row = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => row.current?.scrollBy({ left: dir * 220, behavior: 'smooth' });

  return (
    <section className="cs-tile flex min-w-0 flex-col p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="cs-tile-title">Upcoming events</p>
          <p className="cs-tile-sub">Next on the chapter calendar</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="cs-icon-btn" aria-label="Previous events" onClick={() => scroll(-1)}>
            <ChevronLeft />
          </button>
          <button type="button" className="cs-icon-btn" aria-label="More events" onClick={() => scroll(1)}>
            <ChevronRight />
          </button>
          <Link href={`${ADMIN_BASE}/events`} className="cs-btn cs-btn-ghost cs-btn-sm">
            All
          </Link>
        </div>
      </div>

      {events.length === 0 ? (
        <p className="grid flex-1 place-items-center rounded-2xl border border-dashed border-white/10 py-10 text-center text-sm text-white/50">
          <span>
            Nothing scheduled.{' '}
            <Link href={`${ADMIN_BASE}/events?new=1`} className="text-gold hover:underline">
              Add an event
            </Link>
          </span>
        </p>
      ) : (
        <div ref={row} className="cs-carousel">
          {events.slice(0, 10).map((e, i) => {
            const d = new Date(`${formatSqlDate(e.event_date)}T00:00:00`);
            return (
              <Link key={e.id} href={`${ADMIN_BASE}/events?edit=${e.id}`} className={`cs-ev${i === 0 ? ' is-featured' : ''}`}>
                <span className="cs-ev-date">
                  <span>{d.toLocaleDateString('en-PH', { month: 'short' })}</span>
                  <strong>{d.getDate()}</strong>
                  <span>{d.toLocaleDateString('en-PH', { weekday: 'short' })}</span>
                </span>
                {i === 0 ? <span className="cs-ev-tag">Next up</span> : null}
                <span className="cs-ev-title">{e.title}</span>
                <span className="cs-ev-meta">
                  <Clock /> {e.event_time || 'Time TBA'}
                </span>
                <span className="cs-ev-meta">
                  <MapPin /> {e.location || 'Place TBA'}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
