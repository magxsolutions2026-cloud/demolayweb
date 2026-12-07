'use client';

import { Check, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useAdminData } from '@/components/admin/AdminDataProvider';
import { ADMIN_BASE } from '@/components/admin/shell/nav';
import { peso } from '@/components/admin/funds/orderExports';
import { EventCarousel } from '@/components/admin/ui/EventCarousel';
import { Ring } from '@/components/admin/ui/Ring';
import { Sparkline } from '@/components/admin/ui/Sparkline';
import { PageHeader } from '@/components/admin/ui/PageHeader';
import { StatusChip } from '@/components/admin/ui/StatusChip';
import { formatSqlDate } from '@/lib/formatDb';
import { formatRelativeTime } from '@/lib/formatRelativeTime';
import { ActivityChart, type ActivityRange } from './ActivityChart';

function todayYmd() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
}

function TileHead({ title, sub, href, linkLabel }: { title: string; sub: string; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <p className="cs-tile-title">{title}</p>
        <p className="cs-tile-sub">{sub}</p>
      </div>
      {href ? (
        <Link href={href} className="cs-btn cs-btn-ghost cs-btn-sm shrink-0">
          {linkLabel ?? 'View all'} <ChevronRight />
        </Link>
      ) : null}
    </div>
  );
}

type DriveRow = { id: number; status: string; campaign_type: string; goal_amount: number | string; raised: number | string };

const PAID = new Set(['paid', 'ready', 'claimed']);
const DAY_MS = 24 * 60 * 60 * 1000;

export function OverviewSection() {
  const { username, landing, petitioners, events, orders, fundsRefreshSignal, setPetitionerStatus } = useAdminData();
  const [range, setRange] = useState<ActivityRange>('weeks');
  const [drives, setDrives] = useState<DriveRow[]>([]);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/funds/campaigns', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : { campaigns: [] }))
      .then((j) => !cancelled && setDrives(Array.isArray(j.campaigns) ? j.campaigns : []))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [fundsRefreshSignal]);

  const stats = useMemo(() => {
    const status = (s: string) => petitioners.filter((p) => p.status.toLowerCase() === s);
    const pending = status('pending').sort(
      (a, b) => new Date(b.submitted_at ?? 0).getTime() - new Date(a.submitted_at ?? 0).getTime(),
    );
    const approved = status('approved').length;
    const knights = status('initiated').length;
    const today = todayYmd();
    const upcoming = events
      .filter((e) => formatSqlDate(e.event_date) >= today)
      .sort((a, b) => formatSqlDate(a.event_date).localeCompare(formatSqlDate(b.event_date)));
    const unpaid = orders.filter((o) => o.status === 'pending');
    return { pending, approved, knights, upcoming, unpaid };
  }, [petitioners, events, orders]);

  /** Money raised by fundraisers that are running now, against their goals. */
  const money = useMemo(() => {
    const active = drives.filter((d) => d.status === 'active');
    const activeIds = new Set(active.map((d) => d.id));
    const raised = active.reduce((n, d) => n + Number(d.raised || 0), 0);
    const goal = active.reduce((n, d) => n + Number(d.goal_amount || 0), 0);
    const fromOrders = orders
      .filter((o) => activeIds.has(o.campaign_id) && PAID.has(o.status))
      .reduce((n, o) => n + Number(o.total_amount || 0), 0);
    return { raised, goal, fromOrders: Math.min(fromOrders, raised), other: Math.max(0, raised - fromOrders), count: active.length };
  }, [drives, orders]);

  /** Petitions + orders per day over the last 14 days. */
  const daily = useMemo(() => {
    const out = new Array<number>(14).fill(0);
    for (const v of [...petitioners.map((p) => p.submitted_at), ...orders.map((o) => o.created_at)]) {
      const t = v ? new Date(v).getTime() : NaN;
      const ago = Math.floor((now - t) / DAY_MS);
      if (ago >= 0 && ago < 14) out[13 - ago] += 1;
    }
    return out;
  }, [petitioners, orders, now]);

  const firstName = username.trim().split(/\s+/)[0] || username;

  return (
    <>
      <PageHeader
        kicker={`Overview · ${landing.hero?.title?.trim() || 'T. De Leon Chapter No. 47'}`}
        title={`Welcome back, ${firstName}`}
        lead="Here is what needs you today, and how the chapter is doing."
        meta={
          <>
            <StatusChip tone="green">Live</StatusChip>
            <StatusChip tone={stats.pending.length ? 'amber' : 'muted'}>{stats.pending.length} pending {stats.pending.length === 1 ? 'petition' : 'petitions'}</StatusChip>
            <StatusChip tone="muted">{stats.upcoming.length} upcoming {stats.upcoming.length === 1 ? 'event' : 'events'}</StatusChip>
          </>
        }
        actions={
          <Link href={`${ADMIN_BASE}/events?new=1`} className="cs-btn cs-btn-primary">
            New event
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-[14px] xl:grid-cols-12">
        <section className="cs-tile flex flex-col p-5 xl:col-span-4">
          <TileHead
            title="Raised"
            sub={money.count ? `${money.count} running ${money.count === 1 ? 'fundraiser' : 'fundraisers'} vs goal` : 'No fundraiser is running'}
            href={`${ADMIN_BASE}/funds`}
            linkLabel="Funds"
          />
          <div className="flex flex-1 flex-wrap items-center justify-center gap-6">
            <Ring
              value={money.raised}
              total={money.goal}
              size={156}
              center={
                <>
                  <p className="font-[family-name:var(--font-display)] text-xl font-extrabold text-[var(--cs-ink)]">{peso(money.raised)}</p>
                  <p className="cs-label mt-1">{money.goal ? `${Math.min(100, Math.round((money.raised / money.goal) * 100))}% of goal` : 'raised'}</p>
                </>
              }
            />
            <dl className="grid gap-3 text-sm">
              {[
                { label: 'From orders', value: money.fromOrders, dot: '#d4af37' },
                { label: 'Other income', value: money.other, dot: '#a3192c' },
                { label: 'Goal', value: money.goal, dot: 'rgba(255,255,255,0.25)' },
              ].map((row) => (
                <div key={row.label}>
                  <dt className="cs-legend">
                    <i style={{ background: row.dot }} />
                    {row.label}
                  </dt>
                  <dd className="mt-1 font-[family-name:var(--font-display)] text-base font-bold tabular-nums">{peso(row.value)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <div className="min-w-0 xl:col-span-8">
          <EventCarousel events={stats.upcoming} />
        </div>

        <section className="cs-tile min-w-0 p-5 xl:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="cs-tile-title">Analytics</p>
              <p className="cs-tile-sub">New petitions and orders</p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <span className="cs-legend">
                <i style={{ background: '#d4af37' }} /> Petitions
              </span>
              <span className="cs-legend">
                <i style={{ background: '#e0566b' }} /> Orders
              </span>
              <div className="cs-seg" role="group" aria-label="Range">
                <button type="button" aria-pressed={range === 'weeks'} onClick={() => setRange('weeks')}>
                  8 weeks
                </button>
                <button type="button" aria-pressed={range === 'months'} onClick={() => setRange('months')}>
                  6 months
                </button>
              </div>
            </div>
          </div>
          <ActivityChart
            petitionDates={petitioners.map((p) => p.submitted_at)}
            orderDates={orders.map((o) => o.created_at)}
            range={range}
          />
        </section>

        <section className="cs-tile flex flex-col p-5 xl:col-span-4">
          <TileHead title="Recent activity" sub="What needs a decision" />
          <div className="grid grid-cols-2 gap-3">
            <Link href={`${ADMIN_BASE}/members?status=pending`} className="cs-stat cs-stat-maroon">
              <strong>{stats.pending.length}</strong>
              <span>Pending petitions</span>
            </Link>
            <Link href={`${ADMIN_BASE}/orders?status=pending`} className="cs-stat cs-stat-gold">
              <strong>{stats.unpaid.length}</strong>
              <span>Unpaid orders</span>
            </Link>
          </div>
          <div className="mt-auto pt-5">
            <Sparkline values={daily} height={80} />
            <p className="cs-label mt-2 flex justify-between">
              <span>14 days ago</span>
              <span>Petitions + orders per day</span>
              <span>Today</span>
            </p>
          </div>
        </section>

        <section className="cs-tile p-5 xl:col-span-8">
          <TileHead
            title="Pending petitions"
            sub="Newest membership petitions. Approving emails the parent consent form."
            href={`${ADMIN_BASE}/members?status=pending`}
          />
          {stats.pending.length === 0 ? (
            <div className="grid place-items-center gap-2 rounded-2xl border border-dashed border-white/10 py-10 text-center">
              <Check className="h-7 w-7 text-[var(--cs-green)]" />
              <p className="text-sm text-white/70">All caught up. No petitions are waiting.</p>
            </div>
          ) : (
            <ul className="grid gap-2">
              {stats.pending.slice(0, 5).map((p) => (
                <li key={p.id} className="cs-mini">
                  <span className="cs-avatar-sm">{p.name.trim().charAt(0).toUpperCase() || '?'}</span>
                  <Link href={`${ADMIN_BASE}/members?status=pending&open=${p.id}`} className="min-w-0 flex-1 hover:text-gold">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className="block truncate text-xs text-white/45">
                      {p.school || 'No school given'} · age {p.age} · {formatRelativeTime(p.submitted_at)}
                    </span>
                  </Link>
                  <button type="button" className="cs-btn cs-btn-ok cs-btn-sm" onClick={() => void setPetitionerStatus([p.id], 'Approved')}>
                    <Check /> <span className="hidden sm:inline">Approve</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="cs-tile flex flex-col p-5 xl:col-span-4">
          <TileHead title="Approval rate" sub="Approved out of all petitions" />
          <div className="flex flex-1 flex-wrap items-center justify-around gap-5">
            <Ring value={stats.approved + stats.knights} total={stats.approved + stats.knights + stats.pending.length} label="Approved" />
            <dl className="grid gap-3 text-sm">
              {[
                { label: 'Sir Knights', value: stats.knights, tone: 'green' as const },
                { label: 'Petitioners', value: stats.approved, tone: 'gold' as const },
                { label: 'Pending', value: stats.pending.length, tone: 'amber' as const },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-6">
                  <dt>
                    <StatusChip tone={row.tone}>{row.label}</StatusChip>
                  </dt>
                  <dd className="font-[family-name:var(--font-display)] text-lg font-bold tabular-nums">{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </div>
    </>
  );
}
