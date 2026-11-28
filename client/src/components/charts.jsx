// Chart.js charts used on the Dashboard and Reports pages.
import { ArcElement, BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip } from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import { formatMoney, monthLabel } from '../utils/format';

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);
ChartJS.defaults.font.family = getComputedStyle(document.documentElement).getPropertyValue('--font') || 'system-ui, sans-serif';
ChartJS.defaults.color = '#4b5563';

/** Doughnut of spending by category. rows: [{ name, color, total }] */
export function CategoryDoughnut({ rows, currency, height = 260 }) {
  const data = rows.filter((r) => r.total > 0);
  if (!data.length) return <p className="muted center">No spending to show.</p>;
  const total = data.reduce((s, r) => s + r.total, 0);
  return (
    <div style={{ height }} className="chart-box">
      <Doughnut
        aria-label="Doughnut chart of spending by category"
        role="img"
        data={{
          labels: data.map((r) => r.name),
          datasets: [{ data: data.map((r) => r.total), backgroundColor: data.map((r) => r.color), borderWidth: 2, borderColor: '#fff' }],
        }}
        options={{
          maintainAspectRatio: false,
          cutout: '62%',
          plugins: {
            legend: { position: 'right', labels: { boxWidth: 12, padding: 10 } },
            tooltip: {
              callbacks: {
                label: (ctx) => ` ${ctx.label}: ${formatMoney(ctx.raw, currency)} (${Math.round((ctx.raw / total) * 100)}%)`,
              },
            },
          },
        }}
      />
    </div>
  );
}

/** Bar chart of totals per month. rows: [{ month: 'YYYY-MM', total }] ; highlight = month to color darker */
export function MonthlyBars({ rows, currency, highlight, height = 260 }) {
  if (!rows.length) return <p className="muted center">No data for this period.</p>;
  return (
    <div style={{ height }} className="chart-box">
      <Bar
        aria-label="Bar chart of spending per month"
        role="img"
        data={{
          labels: rows.map((r) => monthLabel(r.month, true)),
          datasets: [
            {
              label: 'Spent',
              data: rows.map((r) => r.total),
              backgroundColor: rows.map((r) => (r.month === highlight ? '#00853E' : '#9fd3b2')),
              borderRadius: 6,
              maxBarThickness: 48,
            },
          ],
        }}
        options={{
          maintainAspectRatio: false,
          plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => ` ${formatMoney(ctx.raw, currency)}` } } },
          scales: {
            y: { beginAtZero: true, ticks: { callback: (v) => formatMoney(v, currency).replace(/\.00$/, '') } },
            x: { grid: { display: false } },
          },
        }}
      />
    </div>
  );
}

/** Horizontal bars, e.g. spending by payment method. rows: [{ label, total }] */
export function HorizontalBars({ rows, currency, color = '#2980B9', height = 220 }) {
  if (!rows.length) return <p className="muted center">No data for this period.</p>;
  return (
    <div style={{ height }} className="chart-box">
      <Bar
        aria-label="Horizontal bar chart"
        role="img"
        data={{ labels: rows.map((r) => r.label), datasets: [{ data: rows.map((r) => r.total), backgroundColor: color, borderRadius: 5, maxBarThickness: 28 }] }}
        options={{
          indexAxis: 'y',
          maintainAspectRatio: false,
          plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => ` ${formatMoney(ctx.raw, currency)}` } } },
          scales: { x: { beginAtZero: true, ticks: { callback: (v) => formatMoney(v, currency).replace(/\.00$/, '') } }, y: { grid: { display: false } } },
        }}
      />
    </div>
  );
}
