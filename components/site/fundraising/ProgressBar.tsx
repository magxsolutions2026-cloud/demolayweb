/** Gold progress toward the drive goal. */
export default function ProgressBar({ raised, goal }: { raised: number; goal: number }) {
  const pct = goal > 0 ? Math.min(100, Math.round((raised / goal) * 100)) : 0;
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <p className="font-serif text-2xl font-bold text-foreground md:text-3xl">
          ₱{raised.toLocaleString('en-PH', { maximumFractionDigits: 0 })}
        </p>
        <p className="pb-1 font-mono text-xs uppercase tracking-[0.18em] text-foreground/55">
          of ₱{goal.toLocaleString('en-PH', { maximumFractionDigits: 0 })} · {pct}%
        </p>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#730e1b] via-[#b8892a] to-[#d4af37] shadow-[0_0_12px_rgba(212,175,55,0.6)]"
          style={{ width: `${Math.max(pct, 2)}%` }}
        />
      </div>
    </div>
  );
}
