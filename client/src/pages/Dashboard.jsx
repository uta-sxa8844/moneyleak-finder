import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { CategoryDoughnut, MonthlyBars } from '../components/charts';
import { Alert, BudgetBar, CategoryDot, EmptyState, Spinner, StatCard } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { currentMonth, formatDate, formatMoney, monthLabel, shiftMonth } from '../utils/format';

export default function Dashboard() {
  const { user } = useAuth();
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api('/reports/summary', { query: { month } })
      .then((d) => !cancelled && setData(d))
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [month]);

  const cur = data?.homeCurrency || user.homeCurrency;
  const money = (n) => formatMoney(n, cur);
  const isCurrent = month === currentMonth();

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Hi {user.name.split(' ')[0]}, here is your spending for {monthLabel(month)}.</p>
        </div>
        <div className="head-actions">
          <div className="month-switch" role="group" aria-label="Change month">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Previous month">
              ◀
            </button>
            <span className="month-name">{monthLabel(month)}</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
              disabled={isCurrent}
              aria-label="Next month"
            >
              ▶
            </button>
          </div>
          <Link to="/expenses/new" className="btn btn-primary">
            + Add Expense
          </Link>
        </div>
      </div>

      <Alert>{error}</Alert>
      {loading && !data && <Spinner />}

      {data && (
        <div className={loading ? 'is-refreshing' : ''}>
          {data.overBudget.length > 0 && (
            <Alert type="warning">
              Over budget in <strong>{data.overBudget.join(', ')}</strong>. <Link to="/categories">Review budgets</Link>
            </Alert>
          )}

          <div className="stats">
            <StatCard label="Spent this month" value={money(data.total)} sub={`${data.count} expense${data.count === 1 ? '' : 's'} · ${money(data.dailyAverage)}/day`} />
            <StatCard
              label="Monthly budget"
              value={data.budgetTotal ? money(data.budgetTotal) : '—'}
              sub={data.budgetTotal ? <BudgetBar spent={data.total} budget={data.budgetTotal} label="Total budget used" /> : <Link to="/categories">Set budgets</Link>}
            />
            <StatCard
              label={data.remaining !== null && data.remaining < 0 ? 'Over budget by' : 'Remaining'}
              value={data.remaining === null ? '—' : money(Math.abs(data.remaining))}
              tone={data.remaining === null ? undefined : data.remaining < 0 ? 'bad' : 'good'}
            />
            <StatCard
              label="vs. last month"
              value={data.changePercent === null ? '—' : `${data.changePercent > 0 ? '▲' : data.changePercent < 0 ? '▼' : ''} ${Math.abs(data.changePercent)}%`}
              tone={data.changePercent === null ? undefined : data.changePercent > 0 ? 'bad' : 'good'}
              sub={`Last month: ${money(data.previousTotal)}`}
            />
          </div>

          {data.count === 0 ? (
            <div className="card">
              <EmptyState
                title={`No expenses in ${monthLabel(month)}`}
                action={
                  <Link to="/expenses/new" className="btn btn-primary">
                    Add your first expense
                  </Link>
                }
              >
                Add expenses to see charts, budgets and money leaks here.
              </EmptyState>
            </div>
          ) : (
            <>
              <div className="grid-2">
                <section className="card" aria-labelledby="by-cat">
                  <h2 id="by-cat">Spending by category</h2>
                  <CategoryDoughnut rows={data.byCategory} currency={cur} />
                </section>
                <section className="card" aria-labelledby="trend">
                  <h2 id="trend">Last 6 months</h2>
                  <MonthlyBars rows={data.trend} currency={cur} highlight={month} />
                </section>
              </div>

              <div className="grid-2">
                <section className="card leak-card" aria-labelledby="leaks">
                  <h2 id="leaks">💧 Leak Finder</h2>
                  <p className="muted small">Small, repeated purchases that quietly add up.</p>
                  {data.leaks.repeated.length === 0 ? (
                    <p className="muted">No repeated purchases found this month. Nice!</p>
                  ) : (
                    <ul className="leak-list">
                      {data.leaks.repeated.map((l) => (
                        <li key={l.label}>
                          <div>
                            <strong>{l.label}</strong>
                            <span className="muted small">
                              {' '}
                              · {l.count}× · avg {money(l.average)}
                            </span>
                          </div>
                          <div className="leak-amt">
                            {money(l.total)}
                            <span className="muted small">≈ {money(l.total * 12)}/yr</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="leak-small">
                    <strong>{data.leaks.smallPurchases.count}</strong> purchases under {money(data.leaks.smallPurchases.limit)} added up to{' '}
                    <strong>{money(data.leaks.smallPurchases.total)}</strong> this month.
                  </div>
                </section>

                <section className="card" aria-labelledby="budgets">
                  <h2 id="budgets">Budgets</h2>
                  {data.byCategory.filter((c) => c.budget).length === 0 ? (
                    <p className="muted">
                      No budgets yet. <Link to="/categories">Set a monthly budget</Link> for a category to track it here.
                    </p>
                  ) : (
                    <ul className="budget-list">
                      {data.byCategory
                        .filter((c) => c.budget)
                        .map((c) => (
                          <li key={c.categoryId}>
                            <div className="budget-row">
                              <span>
                                <CategoryDot color={c.color} /> {c.name}
                              </span>
                              <span className={`small status-${c.status}`}>
                                {money(c.total)} / {money(c.budget)}
                              </span>
                            </div>
                            <BudgetBar spent={c.total} budget={c.budget} label={`${c.name}: ${c.percentOfBudget}% of budget`} />
                          </li>
                        ))}
                    </ul>
                  )}
                </section>
              </div>

              <section className="card" aria-labelledby="recent">
                <div className="card-head">
                  <h2 id="recent">Recent expenses</h2>
                  <Link to="/expenses">View all →</Link>
                </div>
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Description</th>
                      <th scope="col">Category</th>
                      <th scope="col" className="num">
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent.map((e) => (
                      <tr key={e.id}>
                        <td data-label="Date">{formatDate(e.date, { month: 'short', day: 'numeric' })}</td>
                        <td data-label="Description">{e.description || <span className="muted">—</span>}</td>
                        <td data-label="Category">
                          <span>
                            <CategoryDot color={e.category?.color} /> {e.category?.name}
                          </span>
                        </td>
                        <td data-label="Amount" className="num">
                          {money(e.amountHome)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </>
          )}
        </div>
      )}
    </>
  );
}
