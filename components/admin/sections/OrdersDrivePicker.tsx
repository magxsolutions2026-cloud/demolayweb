'use client';

import { ArrowRight, Layers, ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { peso } from '@/components/admin/funds/orderExports';
import { ADMIN_BASE } from '@/components/admin/shell/nav';
import { StatusChip } from '@/components/admin/ui/StatusChip';

export type DriveCard = {
  id: number;
  name: string;
  /** 'open' | 'ended' | 'draft' | 'upcoming' */
  state: 'open' | 'ended' | 'draft' | 'upcoming';
  dates: string | null;
  cover: string | null;
  orders: number;
  toCollect: number;
  proofs: number;
  ready: number;
  collected: number;
};

const STATE_CHIP: Record<DriveCard['state'], { tone: 'green' | 'muted' | 'amber'; label: string }> = {
  open: { tone: 'green', label: 'Open' },
  upcoming: { tone: 'amber', label: 'Upcoming' },
  ended: { tone: 'muted', label: 'Ended' },
  draft: { tone: 'muted', label: 'Draft' },
};

/** First step of Orders: one card per drive with what needs attention, plus an "All fundraisers" card. */
export function OrdersDrivePicker({
  drives,
  loading,
  totalOrders,
  onPick,
}: {
  drives: DriveCard[];
  loading: boolean;
  totalOrders: number;
  onPick: (drive: number | 'all') => void;
}) {
  if (loading) {
    return (
      <div className="grid gap-[14px] sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="cs-tile h-56 animate-pulse" />
        ))}
      </div>
    );
  }

  if (!drives.length) {
    return (
      <div className="cs-tile flex flex-col items-start gap-3 p-6">
        <span className="cs-tile-title">No fundraisers yet</span>
        <p className="text-sm text-white/60">Create a product sale under Fundraisers. Its orders will appear here.</p>
        <Link href={`${ADMIN_BASE}/fundraisers`} className="cs-btn cs-btn-primary cs-btn-sm">
          Go to Fundraisers <ArrowRight />
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-[14px] sm:grid-cols-2 xl:grid-cols-3">
      {drives.map((d) => {
        const chip = STATE_CHIP[d.state];
        const waiting = d.toCollect + d.ready;
        return (
          <button
            key={d.id}
            type="button"
            onClick={() => onPick(d.id)}
            className="cs-tile group relative flex flex-col overflow-hidden text-left transition hover:shadow-[inset_0_0_0_1px_var(--cs-edge)] focus-visible:shadow-[inset_0_0_0_1px_var(--cs-edge)] focus-visible:outline-none"
          >
            <div className="relative h-28 w-full overflow-hidden bg-[var(--cs-tile-2)]">
              {d.cover ? (
                // eslint-disable-next-line @next/next/no-img-element -- remote storage URL
                <img src={d.cover} alt="" className="h-full w-full object-cover opacity-80 transition duration-500 group-hover:scale-105 group-hover:opacity-100" loading="lazy" />
              ) : (
                <span className="grid h-full w-full place-items-center text-gold/60">
                  <ShoppingBag className="h-8 w-8" />
                </span>
              )}
              <span className="absolute left-3 top-3">
                <StatusChip tone={chip.tone}>{chip.label}</StatusChip>
              </span>
              {waiting ? (
                <span className="absolute right-3 top-3 h-2.5 w-2.5 rounded-full bg-[var(--cs-amber)] shadow-[0_0_10px_var(--cs-amber)]" title="Orders need attention" />
              ) : null}
            </div>
            <div className="flex flex-1 flex-col gap-3 p-4">
              <div>
                <p className="font-semibold leading-snug text-[var(--cs-ink)] group-hover:text-gold">{d.name}</p>
                <p className="mt-1 text-xs text-white/45">
                  {d.dates ? `${d.dates} · ` : ''}
                  {d.orders} {d.orders === 1 ? 'order' : 'orders'}
                </p>
              </div>
              <dl className="mt-auto grid grid-cols-3 gap-2 text-xs">
                <div>
                  <dt className="cs-label">Unpaid</dt>
                  <dd className="mt-1 font-semibold tabular-nums text-[var(--cs-amber)]">
                    {d.toCollect}
                    {d.proofs ? <span className="ml-1 font-normal text-emerald-300/80">({d.proofs} proof)</span> : null}
                  </dd>
                </div>
                <div>
                  <dt className="cs-label">Ready to claim</dt>
                  <dd className="mt-1 font-semibold tabular-nums">{d.ready}</dd>
                </div>
                <div>
                  <dt className="cs-label">Collected</dt>
                  <dd className="mt-1 font-semibold tabular-nums text-gold">{peso(d.collected)}</dd>
                </div>
              </dl>
            </div>
          </button>
        );
      })}

      <button
        type="button"
        onClick={() => onPick('all')}
        className="cs-tile flex min-h-40 flex-col items-start justify-center gap-2 p-5 text-left transition hover:shadow-[inset_0_0_0_1px_var(--cs-edge)]"
      >
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-gold/10 text-gold">
          <Layers className="h-5 w-5" />
        </span>
        <span className="font-semibold text-[var(--cs-ink)]">All fundraisers</span>
        <span className="text-xs text-white/45">
          Every order together · {totalOrders} {totalOrders === 1 ? 'order' : 'orders'}
        </span>
      </button>
    </div>
  );
}
