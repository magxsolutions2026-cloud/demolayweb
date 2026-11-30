const SEGMENTS = 20;

/** Goal tracker: raised amount, goal and percent over a segmented gold gauge. */
export default function ProgressBar({ raised, goal }: { raised: number; goal: number }) {
  const pct = goal > 0 ? Math.min(100, Math.round((raised / goal) * 100)) : 0;
  const lit = Math.round((pct / 100) * SEGMENTS);
  const money = (n: number) => `₱${n.toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[0.6rem] uppercase tracking-[0.24em] text-foreground/45">Raised</p>
          <p className="mt-1 font-serif text-2xl font-bold text-foreground md:text-3xl">{money(raised)}</p>
        </div>
        <p className="pb-1 text-right font-mono text-[0.65rem] uppercase tracking-[0.18em] text-foreground/55">
          Goal {money(goal)}
          <span className="ml-2 text-base font-bold tracking-normal text-gold">{pct}%</span>
        </p>
      </div>
      <div
        className="mt-3 grid gap-[3px]"
        style={{ gridTemplateColumns: `repeat(${SEGMENTS}, minmax(0, 1fr))` }}
        role="progressbar"
        aria-label="Progress toward the drive goal"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <span key={i} className={`gauge-seg ${i < lit ? 'gauge-seg-on' : ''}`} />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[0.55rem] tracking-[0.2em] text-foreground/30" aria-hidden>
        <span>0</span>
        <span>50</span>
        <span>100</span>
      </div>
    </div>
  );
}
