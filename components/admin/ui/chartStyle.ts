import type { ChartOptions, Plugin, ScriptableContext } from 'chart.js';

/** Brand colors for chart series and breakdowns, in order of use. */
export const BRAND_SERIES = ['#d4af37', '#a3192c', '#e0566b', '#ffb547', '#f1ebe0', '#7d7268'];

/** Vertical gold guide line under the hovered point. */
export const guideLine: Plugin<'line'> = {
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

/** Vertical gradient fill under a line, from `rgb` (e.g. "212,175,55") to transparent. */
export const areaFill = (rgb: string) => (ctx: ScriptableContext<'line'>) => {
  const area = ctx.chart.chartArea;
  if (!area) return `rgba(${rgb},0.15)`;
  const g = ctx.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
  g.addColorStop(0, `rgba(${rgb},0.38)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  return g;
};

/** A smooth area series styled like the Overview chart. */
export function areaSeries(label: string, data: number[], hex: string, rgb: string) {
  return {
    label,
    data,
    borderColor: hex,
    backgroundColor: areaFill(rgb),
    fill: true,
    tension: 0.42,
    borderWidth: 2.5,
    pointRadius: 0,
    pointHoverRadius: 7,
    pointHoverBorderWidth: 3,
    pointHoverBackgroundColor: '#0f0b0d',
    pointHoverBorderColor: '#f1ebe0',
  };
}

/** Shared options for the smooth area charts; pass a tick formatter for money. */
export function areaOptions(formatY?: (v: number) => string): ChartOptions<'line'> {
  return {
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
        callbacks: formatY ? { label: (c) => ` ${c.dataset.label}: ${formatY(Number(c.parsed.y))}` } : undefined,
      },
    },
    scales: {
      x: { grid: { display: false }, border: { display: false }, ticks: { color: 'rgba(241,235,224,0.45)', font: { size: 10 } } },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: 'rgba(255,255,255,0.05)' },
        ticks: {
          color: 'rgba(241,235,224,0.45)',
          precision: 0,
          font: { size: 10 },
          maxTicksLimit: 5,
          callback: formatY ? (v) => formatY(Number(v)) : undefined,
        },
      },
    },
  };
}
