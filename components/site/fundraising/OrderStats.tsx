const SEGMENTS = 20;

/**
 * Drive tracker for the public card: orders placed and pieces sold, and, when the product has a stock
 * limit, a segmented gauge of sold vs. stock with how many are left.
 */
export default function OrderStats({
  orders,
  sold,
  stock,
}: {
  orders: number;
  sold: number;
  stock: number | null;
}) {
  const left = stock == null ? null : Math.max(stock - sold, 0);
  const pct = stock ? Math.min(100, Math.round((sold / stock) * 100)) : 0;
  const lit = Math.round((pct / 100) * SEGMENTS);
  const pcs = (n: number) => `${n.toLocaleString('en-PH')} ${n === 1 ? 'pc' : 'pcs'}`;

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[0.6rem] uppercase tracking-[0.24em] text-foreground/45">Orders</p>
          <p className="mt-1 font-serif text-2xl font-bold text-foreground md:text-3xl">
            {orders.toLocaleString('en-PH')}
            <span className="ml-2 font-mono text-xs font-normal tracking-[0.14em] text-foreground/50">{pcs(sold)} ordered</span>
          </p>
        </div>
        <div className="pb-1 text-right">
          <p className="font-mono text-[0.6rem] uppercase tracking-[0.24em] text-foreground/45">Stock</p>
          {stock == null ? (
            <p className="mt-1 font-mono text-sm tracking-[0.12em] text-gold">Unlimited</p>
          ) : (
            <p className="mt-1 font-mono text-sm tracking-[0.12em] text-foreground/75">
              {sold.toLocaleString('en-PH')} / {stock.toLocaleString('en-PH')}
              <span className={`ml-2 font-bold tracking-normal ${left === 0 ? 'text-rose-300' : 'text-gold'}`}>
                {left === 0 ? 'Sold out' : `${pcs(left ?? 0)} left`}
              </span>
            </p>
          )}
        </div>
      </div>

      {stock != null ? (
        <div
          className="mt-3 grid gap-[3px]"
          style={{ gridTemplateColumns: `repeat(${SEGMENTS}, minmax(0, 1fr))` }}
          role="progressbar"
          aria-label="Stock sold"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          {Array.from({ length: SEGMENTS }, (_, i) => (
            <span key={i} className={`gauge-seg ${i < lit ? 'gauge-seg-on' : ''}`} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
