'use client';

import { CategoryScale, Chart as ChartJS, Filler, LinearScale, LineElement, PointElement, Tooltip } from 'chart.js';
import { useMemo } from 'react';
import { Line } from 'react-chartjs-2';
import { areaOptions, areaSeries, guideLine } from '@/components/admin/ui/chartStyle';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);

export type MonthlyPoint = { month: string; raised: number; disbursed: number };
export type TypeSlice = { type: string; amount: number };
export type CategorySlice = { category: string; amount: number };

const shortPeso = (v: number) =>
  v >= 1000 ? `₱${(v / 1000).toLocaleString('en-PH', { maximumFractionDigits: 1 })}k` : `₱${v.toLocaleString('en-PH')}`;

const monthLabel = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return y && m ? new Date(y, m - 1, 1).toLocaleDateString('en-PH', { month: 'short', year: '2-digit' }) : ym;
};

/** Income vs expenses per month, as a smooth area chart like the Overview. */
export function FundsTrendChart({ monthlySeries }: { monthlySeries: MonthlyPoint[] }) {
  const data = useMemo(
    () => ({
      labels: monthlySeries.map((m) => monthLabel(m.month)),
      datasets: [
        areaSeries('Income', monthlySeries.map((m) => Number(m.raised)), '#d4af37', '212,175,55'),
        areaSeries('Expenses', monthlySeries.map((m) => Number(m.disbursed)), '#e0566b', '163,25,44'),
      ],
    }),
    [monthlySeries],
  );
  const options = useMemo(() => areaOptions(shortPeso), []);

  if (monthlySeries.length === 0) {
    return (
      <p className="grid h-[260px] place-items-center rounded-2xl border border-dashed border-white/10 text-sm text-white/50">
        No income or expenses yet.
      </p>
    );
  }
  return (
    <div className="h-[260px]">
      <Line data={data} options={options} plugins={[guideLine]} />
    </div>
  );
}
