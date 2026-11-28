import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { Alert, CategoryDot, ConfirmDialog, EmptyState, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { PAYMENT_METHODS, SORT_OPTIONS } from '../utils/constants';
import { formatDate, formatMoney } from '../utils/format';

const FILTER_KEYS = ['q', 'category', 'from', 'to', 'min', 'max', 'payment', 'sort'];

/** Turns a list of expenses into a CSV file and downloads it. */
function downloadCsv(rows, currency) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['Date', 'Description', 'Category', 'Payment method', 'Amount', 'Currency', 'Exchange rate', `Amount (${currency})`, 'Notes'];
  const lines = rows.map((e) =>
    [e.date, e.description, e.category?.name, e.paymentMethod, e.amount, e.currency, e.exchangeRate, e.amountHome, e.notes].map(esc).join(',')
  );
  const blob = new Blob([[header.map(esc).join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `moneyleak-expenses-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Expenses() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(location.state?.notice || '');
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [search, setSearch] = useState(params.get('q') || '');

  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || '']));
  const page = Number(params.get('page')) || 1;
  const queryString = params.toString();

  // Clear the "saved" message from history so it doesn't show again on refresh.
  useEffect(() => {
    if (location.state?.notice) navigate(location.pathname + location.search, { replace: true, state: null });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    api('/categories')
      .then((d) => setCategories(d.categories))
      .catch(() => {});
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    const query = Object.fromEntries(new URLSearchParams(queryString));
    return api('/expenses', { query: { limit: 10, ...query } })
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [queryString]);

  useEffect(() => {
    load();
  }, [load]);

  const updateParams = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in changes)) next.delete('page'); // new filters start at page 1
    setParams(next, { replace: true });
  };

  // Search box waits until the user stops typing for 350 ms.
  useEffect(() => {
    if (search === (params.get('q') || '')) return undefined;
    const t = setTimeout(() => updateParams({ q: search.trim() }), 350);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasFilters = FILTER_KEYS.some((k) => k !== 'sort' && filters[k]);
  const clearFilters = () => {
    setSearch('');
    setParams(filters.sort ? { sort: filters.sort } : {}, { replace: true });
  };

  const amountError = filters.min && filters.max && Number(filters.min) > Number(filters.max) ? 'Minimum amount is larger than maximum.' : '';
  const dateError = filters.from && filters.to && filters.from > filters.to ? 'Start date is after end date.' : '';

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await api(`/expenses/${toDelete.id}`, { method: 'DELETE' });
      setToDelete(null);
      setNotice('Expense deleted.');
      // If we deleted the last item on this page, go back one page.
      if (data.items.length === 1 && page > 1) updateParams({ page: String(page - 1) });
      else load();
    } catch (err) {
      setError(err.message);
      setToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const exportCsv = async () => {
    setExporting(true);
    setError('');
    try {
      const query = Object.fromEntries(new URLSearchParams(queryString));
      delete query.page;
      let all = [];
      let p = 1;
      let pages = 1;
      do {
        const d = await api('/expenses', { query: { ...query, page: p, limit: 100 } });
        all = all.concat(d.items);
        pages = d.pages;
        p += 1;
      } while (p <= pages && p <= 50);
      downloadCsv(all, user.homeCurrency);
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  };

  const cur = data?.homeCurrency || user.homeCurrency;

  return (
    <>
      <div className="page-head">
        <h1>Expenses</h1>
        <div className="head-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv} disabled={exporting || !data?.total}>
            {exporting ? 'Exporting…' : '⬇ Export CSV'}
          </button>
          <Link to="/expenses/new" className="btn btn-primary">
            + Add Expense
          </Link>
        </div>
      </div>

      <Alert type="success" onClose={() => setNotice('')}>
        {notice}
      </Alert>
      <Alert onClose={() => setError('')}>{error}</Alert>

      <section className="card filters" aria-label="Search and filters">
        <div className="filter-grid">
          <div className="field grow">
            <label htmlFor="f-q">Search</label>
            <input id="f-q" type="search" placeholder="Description or notes…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="f-cat">Category</label>
            <select id="f-cat" value={filters.category} onChange={(e) => updateParams({ category: e.target.value })}>
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-pay">Payment</label>
            <select id="f-pay" value={filters.payment} onChange={(e) => updateParams({ payment: e.target.value })}>
              <option value="">All methods</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-sort">Sort by</label>
            <select id="f-sort" value={filters.sort || 'date_desc'} onChange={(e) => updateParams({ sort: e.target.value === 'date_desc' ? '' : e.target.value })}>
              {SORT_OPTIONS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-from">From</label>
            <input id="f-from" type="date" value={filters.from} onChange={(e) => updateParams({ from: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="f-to">To</label>
            <input id="f-to" type="date" value={filters.to} onChange={(e) => updateParams({ to: e.target.value })} />
          </div>
          <div className="field narrow">
            <label htmlFor="f-min">Min {cur}</label>
            <input id="f-min" inputMode="decimal" value={filters.min} onChange={(e) => updateParams({ min: e.target.value.replace(/[^\d.]/g, '') })} />
          </div>
          <div className="field narrow">
            <label htmlFor="f-max">Max {cur}</label>
            <input id="f-max" inputMode="decimal" value={filters.max} onChange={(e) => updateParams({ max: e.target.value.replace(/[^\d.]/g, '') })} />
          </div>
        </div>
        {(amountError || dateError) && <div className="field-error">{amountError || dateError}</div>}
        {hasFilters && (
          <button type="button" className="link-btn" onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </section>

      {loading && !data && <Spinner />}

      {data && (
        <section className={`card ${loading ? 'is-refreshing' : ''}`} aria-live="polite">
          {data.total === 0 ? (
            hasFilters ? (
              <EmptyState title="No matching expenses">Try different filters or clear them.</EmptyState>
            ) : (
              <EmptyState
                title="No expenses yet"
                action={
                  <Link to="/expenses/new" className="btn btn-primary">
                    Add your first expense
                  </Link>
                }
              >
                Start logging what you spend to find your money leaks.
              </EmptyState>
            )
          ) : (
            <>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Description</th>
                    <th scope="col">Category</th>
                    <th scope="col">Payment</th>
                    <th scope="col" className="num">
                      Amount
                    </th>
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((e) => (
                    <tr key={e.id}>
                      <td data-label="Date">{formatDate(e.date)}</td>
                      <td data-label="Description">
                        <span>
                          {e.description || <span className="muted">—</span>}
                          {e.notes && <span className="muted small clip block">{e.notes}</span>}
                        </span>
                      </td>
                      <td data-label="Category">
                        <span>
                          <CategoryDot color={e.category?.color} /> {e.category?.name}
                        </span>
                      </td>
                      <td data-label="Payment">{e.paymentMethod}</td>
                      <td data-label="Amount" className="num">
                        <span>
                          <strong>{formatMoney(e.amountHome, cur)}</strong>
                          {e.currency !== cur && <span className="muted small block">{formatMoney(e.amount, e.currency)}</span>}
                        </span>
                      </td>
                      <td className="actions">
                        <Link to={`/expenses/${e.id}/edit`} className="btn btn-ghost btn-sm" aria-label={`Edit ${e.description || 'expense'}`}>
                          Edit
                        </Link>
                        <button type="button" className="btn btn-danger-ghost btn-sm" onClick={() => setToDelete(e)} aria-label={`Delete ${e.description || 'expense'}`}>
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="table-foot">
                <span>
                  <strong>{hasFilters ? 'Filtered total' : 'Total'}:</strong> {formatMoney(data.totalAmount, cur)} ({data.total} expense{data.total === 1 ? '' : 's'})
                </span>
                {data.pages > 1 && (
                  <nav className="pager" aria-label="Pages">
                    <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => updateParams({ page: String(page - 1) })}>
                      ◀ Prev
                    </button>
                    <span>
                      Page {data.page} of {data.pages}
                    </span>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={page >= data.pages} onClick={() => updateParams({ page: String(page + 1) })}>
                      Next ▶
                    </button>
                  </nav>
                )}
              </div>
            </>
          )}
        </section>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete this expense?"
        busy={deleting}
        onCancel={() => setToDelete(null)}
        onConfirm={confirmDelete}
      >
        {toDelete && (
          <p>
            <strong>{toDelete.description || 'Expense'}</strong> on {formatDate(toDelete.date)} for <strong>{formatMoney(toDelete.amountHome, cur)}</strong> will be
            permanently deleted.
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}
