import { BRAND_SERIES } from '@/components/admin/ui/chartStyle';
import { formatCurrency } from '@/lib/formatCurrency';

const TYPE_LABEL: Record<string, string> = {
  donations: 'Donations',
  events: 'Events',
  contributions: 'Contributions',
  sponsors: 'Sponsors',
  merchandise: 'Fundraiser orders',
  other: 'Other',
};

type Slice = { label: string; amount: number };

/** Donut split into brand-colored segments, with the total in the middle and a legend beside it. */
export function SourcesDonut({ sources }: { sources: Array<{ type: string; amount: number }> }) {
  const slices: Slice[] = sources
    .map((s) => ({ label: TYPE_LABEL[s.type] ?? s.type, amount: Number(s.amount) || 0 }))
    .filter((s) => s.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  const total = slices.reduce((n, s) => n + s.amount, 0);

  if (!total) {
    return (
      <p className="grid flex-1 place-items-center rounded-2xl border border-dashed border-white/10 py-10 text-center text-sm text-white/50">
        No fund sources yet.
      </p>
    );
  }

  const r = 50;
  const c = 2 * Math.PI * r;
  const gap = slices.length > 1 ? 3 : 0;
  // Where each segment starts along the circle.
  const starts = slices.map((_, i) => slices.slice(0, i).reduce((n, s) => n + (s.amount / total) * c, 0));

  return (
    <div className="flex flex-1 flex-wrap items-center justify-center gap-6">
      <div className="relative grid h-[156px] w-[156px] shrink-0 place-items-center">
        <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle className="cs-ring-track" cx="60" cy="60" r={r} strokeWidth="11" />
          {slices.map((s, i) => {
            const len = (s.amount / total) * c;
            return (
              <circle
                key={s.label}
                cx="60"
                cy="60"
                r={r}
                fill="none"
                strokeWidth="11"
                stroke={BRAND_SERIES[i % BRAND_SERIES.length]}
                strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
                strokeDashoffset={-starts[i]}
              />
            );
          })}
        </svg>
        <div className="text-center">
          <p className="font-[family-name:var(--font-display)] text-lg font-extrabold text-[var(--cs-ink)]">{formatCurrency(total)}</p>
          <p className="cs-label mt-1">Total in</p>
        </div>
      </div>
      <ul className="grid min-w-[150px] gap-2.5 text-sm">
        {slices.map((s, i) => (
          <li key={s.label} className="flex items-center justify-between gap-4">
            <span className="cs-legend">
              <i style={{ background: BRAND_SERIES[i % BRAND_SERIES.length] }} />
              {s.label}
            </span>
            <span className="tabular-nums text-white/80">{Math.round((s.amount / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Spending per category as horizontal bars, largest first. */
export function CategoryBars({ categories }: { categories: Array<{ category: string; amount: number }> }) {
  const rows = categories
    .map((c) => ({ label: c.category || 'Uncategorized', amount: Number(c.amount) || 0 }))
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  const max = Math.max(1, ...rows.map((r) => r.amount));

  if (rows.length === 0) {
    return (
      <p className="grid flex-1 place-items-center rounded-2xl border border-dashed border-white/10 py-10 text-center text-sm text-white/50">
        No disbursements yet.
      </p>
    );
  }
  return (
    <ul className="grid gap-3.5">
      {rows.map((r, i) => (
        <li key={r.label} className="grid gap-1.5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-white/85">{r.label}</span>
            <span className="shrink-0 font-[family-name:var(--font-display)] font-bold tabular-nums">{formatCurrency(r.amount)}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/[0.05]">
            <div
              className="h-full rounded-full"
              style={{
                width: `${(r.amount / max) * 100}%`,
                background: i === 0 ? 'var(--cs-grad)' : BRAND_SERIES[(i + 1) % BRAND_SERIES.length],
                boxShadow: i === 0 ? '0 0 14px rgba(212,175,55,0.35)' : undefined,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
