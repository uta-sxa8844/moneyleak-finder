import { useEffect, useState } from 'react';
import { api } from '../api';
import { CategoryDoughnut, HorizontalBars, MonthlyBars } from '../components/charts';
import { Alert, CategoryDot, EmptyState, Spinner, StatCard } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { daysAgo, formatDate, formatMoney, todayStr } from '../utils/format';

const firstOfMonth = (monthsBack) => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - monthsBack);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};

const PRESETS = [
  ['This month', () => [firstOfMonth(0), todayStr()]],
  ['Last 30 days', () => [daysAgo(29), todayStr()]],
  ['Last 3 months', () => [firstOfMonth(2), todayStr()]],
  ['Last 6 months', () => [firstOfMonth(5), todayStr()]],
  ['This year', () => [`${new Date().getFullYear()}-01-01`, todayStr()]],
];

export default function Reports() {
  const { user } = useAuth();
  const [[from, to], setRange] = useState(PRESETS[3][1]());
  const [preset, setPreset] = useState(PRESETS[3][0]);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!from || !to || from > to) return undefined;
    let cancelled = false;
    setLoading(true);
    setError('');
    api('/reports/range', { query: { from, to } })
      .then((d) => !cancelled && setData(d))
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [from, to]);

  const cur = data?.homeCurrency || user.homeCurrency;
  const money = (n) => formatMoney(n, cur);
  const months = data?.byMonth.length || 0;

  return (
    <>
      <div className="page-head">
        <h1>Reports</h1>
      </div>

      <section className="card filters" aria-label="Report period">
        <div className="chips" role="group" aria-label="Quick periods">
          {PRESETS.map(([label, fn]) => (
            <button
              key={label}
              type="button"
              className={`chip ${preset === label ? 'on' : ''}`}
              aria-pressed={preset === label}
              onClick={() => {
                setPreset(label);
                setRange(fn());
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="filter-grid">
          <div className="field">
            <label htmlFor="r-from">From</label>
            <input
              id="r-from"
              type="date"
              value={from}
              max={to}
              onChange={(e) => {
                setPreset('');
                setRange([e.target.value, to]);
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="r-to">To</label>
            <input
              id="r-to"
              type="date"
              value={to}
              min={from}
              max={todayStr()}
              onChange={(e) => {
                setPreset('');
                setRange([from, e.target.value]);
              }}
            />
          </div>
        </div>
        {from > to && <div className="field-error">Start date must be before end date.</div>}
      </section>

      <Alert>{error}</Alert>
      {loading && !data && <Spinner />}

      {data &&
        (data.count === 0 ? (
          <div className="card">
            <EmptyState title="No expenses in this period">Choose a different date range.</EmptyState>
          </div>
        ) : (
          <div className={loading ? 'is-refreshing' : ''}>
            <div className="stats">
              <StatCard label="Total spent" value={money(data.total)} sub={`${formatDate(data.from)} – ${formatDate(data.to)}`} />
              <StatCard label="Expenses" value={data.count} sub={`Average ${money(data.average)} each`} />
              <StatCard label="Monthly average" value={money(months ? data.total / months : 0)} sub={`over ${months} month${months === 1 ? '' : 's'}`} />
              <StatCard label="Top category" value={data.byCategory[0]?.name || '—'} sub={data.byCategory[0] ? `${data.byCategory[0].percent}% of spending` : ''} />
            </div>

            <div className="grid-2">
              <section className="card" aria-labelledby="r-cat">
                <h2 id="r-cat">By category</h2>
                <CategoryDoughnut rows={data.byCategory} currency={cur} />
              </section>
              <section className="card" aria-labelledby="r-month">
                <h2 id="r-month">By month</h2>
                <MonthlyBars rows={data.byMonth} currency={cur} />
              </section>
            </div>

            <div className="grid-2">
              <section className="card" aria-labelledby="r-table">
                <h2 id="r-table">Category breakdown</h2>
                <table className="table compact">
                  <thead>
                    <tr>
                      <th scope="col">Category</th>
                      <th scope="col" className="num">
                        Count
                      </th>
                      <th scope="col" className="num">
                        Total
                      </th>
                      <th scope="col" className="num">
                        Share
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byCategory.map((c) => (
                      <tr key={c.categoryId}>
                        <td data-label="Category">
                          <span>
                            <CategoryDot color={c.color} /> {c.name}
                          </span>
                        </td>
                        <td data-label="Count" className="num">
                          {c.count}
                        </td>
                        <td data-label="Total" className="num">
                          {money(c.total)}
                        </td>
                        <td data-label="Share" className="num">
                          {c.percent}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              <div>
                <section className="card" aria-labelledby="r-pay">
                  <h2 id="r-pay">By payment method</h2>
                  <HorizontalBars rows={data.byPaymentMethod.map((p) => ({ label: p.method, total: p.total }))} currency={cur} height={200} />
                </section>
                <section className="card" aria-labelledby="r-big">
                  <h2 id="r-big">Largest expenses</h2>
                  <ol className="plain-list">
                    {data.largest.map((e) => (
                      <li key={e.id}>
                        <span>
                          {e.description || '—'} <span className="muted small">· {e.category} · {formatDate(e.date)}</span>
                        </span>
                        <strong>{money(e.amountHome)}</strong>
                      </li>
                    ))}
                  </ol>
                </section>
              </div>
            </div>
          </div>
        ))}
    </>
  );
}
