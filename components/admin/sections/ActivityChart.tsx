'use client';

import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { useMemo, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { areaOptions, areaSeries, guideLine } from '@/components/admin/ui/chartStyle';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);

export type ActivityRange = 'weeks' | 'months';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKS = 8;
const MONTHS = 6;

type Bucket = { label: string; start: number; end: number };

function buckets(range: ActivityRange, now: number): Bucket[] {
  if (range === 'weeks') {
    return Array.from({ length: WEEKS }, (_, i) => {
      const end = now - (WEEKS - 1 - i) * 7 * DAY_MS;
      const start = end - 7 * DAY_MS;
      return { label: new Date(start + 1).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }), start, end };
    });
  }
  const d = new Date(now);
  return Array.from({ length: MONTHS }, (_, i) => {
    const first = new Date(d.getFullYear(), d.getMonth() - (MONTHS - 1 - i), 1);
    const next = new Date(first.getFullYear(), first.getMonth() + 1, 1);
    return { label: first.toLocaleDateString('en-PH', { month: 'short' }), start: first.getTime() - 1, end: next.getTime() - 1 };
  });
}

function count(dates: Array<string | null | undefined>, bs: Bucket[]) {
  const out = new Array<number>(bs.length).fill(0);
  for (const v of dates) {
    const t = v ? new Date(v).getTime() : NaN;
    if (Number.isNaN(t)) continue;
    const i = bs.findIndex((b) => t > b.start && t <= b.end);
    if (i >= 0) out[i] += 1;
  }
  return out;
}

/** Petitions and orders over time as a smooth area chart. */
export function ActivityChart({
  petitionDates,
  orderDates,
  range,
}: {
  petitionDates: Array<string | null | undefined>;
  orderDates: Array<string | null | undefined>;
  range: ActivityRange;
}) {
  const [now] = useState(() => Date.now());
  const data = useMemo(() => {
    const bs = buckets(range, now);
    return {
      labels: bs.map((b) => b.label),
      datasets: [
        areaSeries('Petitions', count(petitionDates, bs), '#d4af37', '212,175,55'),
        areaSeries('Orders', count(orderDates, bs), '#e0566b', '163,25,44'),
      ],
    };
  }, [petitionDates, orderDates, range, now]);

  const options = useMemo(() => areaOptions(), []);

  return (
    <div className="h-[260px]">
      <Line
        data={data}
        plugins={[guideLine]}
        options={options}
      />
    </div>
  );
}
