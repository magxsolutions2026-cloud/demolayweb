import { useId } from 'react';

/** Donut showing `value` out of `total` with a gold-to-maroon stroke. Pass `center` to replace the percentage. */
export function Ring({
  value,
  total,
  label,
  center,
  size = 140,
}: {
  value: number;
  total: number;
  label?: string;
  center?: React.ReactNode;
  size?: number;
}) {
  const gradId = useId();
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90 overflow-visible" aria-hidden>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#d4af37" />
            <stop offset="100%" stopColor="#a3192c" />
          </linearGradient>
        </defs>
        <circle className="cs-ring-track" cx="60" cy="60" r={r} strokeWidth="9" />
        <circle
          className="cs-ring-value"
          cx="60"
          cy="60"
          r={r}
          strokeWidth="9"
          stroke={`url(#${gradId})`}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          style={{ filter: 'drop-shadow(0 0 6px rgba(212,175,55,0.45))' }}
        />
      </svg>
      <div className="px-3 text-center">
        {center ?? (
          <p className="font-[family-name:var(--font-display)] text-3xl font-extrabold text-[var(--cs-ink)]">{pct}%</p>
        )}
        {label ? <p className="cs-label mt-1">{label}</p> : null}
      </div>
    </div>
  );
}
