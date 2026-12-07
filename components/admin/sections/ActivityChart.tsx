'use client';

import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type Plugin,
  type ScriptableContext,
} from 'chart.js';
import { useMemo, useState } from 'react';
import { Line } from 'react-chartjs-2';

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

/** Vertical guide line under the hovered point, like the reference dashboard. */
const guideLine: Plugin<'line'> = {
  id: 'csGuide',
  afterDatasetsDraw(chart) {
    const active = chart.tooltip?.getActiveElements?.() ?? [];
    if (!active.length) return;
    const { ctx, chartArea } = chart;
    const x = active[0].element.x;
    const g = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
    g.addColorStop(0, 'rgba(212,175,55,0.9)');
    g.addColorStop(1, 'rgba(212,175,55,0)');
    ctx.save();
    ctx.strokeStyle = g;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, chartArea.top);
    ctx.lineTo(x, chartArea.bottom);
    ctx.stroke();
    ctx.restore();
  },
};

const fill = (rgb: string) => (ctx: ScriptableContext<'line'>) => {
  const area = ctx.chart.chartArea;
  if (!area) return `rgba(${rgb},0.15)`;
  const g = ctx.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
  g.addColorStop(0, `rgba(${rgb},0.38)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  return g;
};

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
    const line = (label: string, values: number[], hex: string, rgb: string) => ({
      label,
      data: values,
      borderColor: hex,
      backgroundColor: fill(rgb),
      fill: true,
      tension: 0.42,
      borderWidth: 2.5,
      pointRadius: 0,
      pointHoverRadius: 7,
      pointHoverBorderWidth: 3,
      pointHoverBackgroundColor: '#0f0b0d',
      pointHoverBorderColor: '#f1ebe0',
    });
    return {
      labels: bs.map((b) => b.label),
      datasets: [
        line('Petitions', count(petitionDates, bs), '#d4af37', '212,175,55'),
        line('Orders', count(orderDates, bs), '#e0566b', '163,25,44'),
      ],
    };
  }, [petitionDates, orderDates, range, now]);

  return (
    <div className="h-[260px]">
      <Line
        data={data}
        plugins={[guideLine]}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: 'rgba(115,14,27,0.95)',
              borderColor: 'rgba(212,175,55,0.45)',
              borderWidth: 1,
              padding: 10,
              cornerRadius: 12,
              titleColor: '#f1ebe0',
              bodyColor: '#f1ebe0',
              titleFont: { size: 11, weight: 'bold' },
              bodyFont: { size: 12 },
              boxPadding: 4,
              usePointStyle: true,
              caretSize: 6,
            },
          },
          scales: {
            x: { grid: { display: false }, border: { display: false }, ticks: { color: 'rgba(241,235,224,0.45)', font: { size: 10 } } },
            y: {
              beginAtZero: true,
              border: { display: false },
              grid: { color: 'rgba(255,255,255,0.05)' },
              ticks: { color: 'rgba(241,235,224,0.45)', precision: 0, font: { size: 10 }, maxTicksLimit: 5 },
            },
          },
        }}
      />
    </div>
  );
}
