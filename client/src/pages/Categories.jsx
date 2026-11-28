import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import { Alert, BudgetBar, ConfirmDialog, Field, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { CATEGORY_COLORS } from '../utils/constants';
import { currentMonth, formatMoney, monthLabel } from '../utils/format';

const EMPTY = { id: null, name: '', color: CATEGORY_COLORS[0], monthlyBudget: '' };

export default function Categories() {
  const { user } = useAuth();
  const cur = user.homeCurrency;
  const [categories, setCategories] = useState(null);
  const [spent, setSpent] = useState({});
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [c, s] = await Promise.all([api('/categories'), api('/reports/summary', { query: { month: currentMonth() } })]);
      setCategories(c.categories);
      setSpent(Object.fromEntries(s.byCategory.map((r) => [String(r.categoryId), r.total])));
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const edit = (c) => {
    setForm({ id: c.id, name: c.name, color: c.color, monthlyBudget: c.monthlyBudget ?? '' });
    setErrors({});
    document.getElementById('cat-name')?.focus();
  };

  const set = (f) => (e) => {
    setForm((v) => ({ ...v, [f]: e.target.value }));
    if (errors[f]) setErrors((er) => ({ ...er, [f]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const found = {};
    if (!form.name.trim()) found.name = 'Enter a name.';
    else if (form.name.trim().length > 30) found.name = 'Name must be 30 characters or fewer.';
    const budgetText = String(form.monthlyBudget).trim();
    if (budgetText !== '' && !(Number(budgetText) >= 0)) found.monthlyBudget = 'Budget must be a positive number or empty.';
    setErrors(found);
    if (Object.keys(found).length) return;

    const body = { name: form.name.trim(), color: form.color, monthlyBudget: budgetText === '' ? null : Number(budgetText) };
    setSaving(true);
    try {
      if (form.id) await api(`/categories/${form.id}`, { method: 'PUT', body });
      else await api('/categories', { method: 'POST', body });
      setNotice(form.id ? `Saved "${body.name}".` : `Added "${body.name}".`);
      setForm(EMPTY);
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.errors.length) setErrors(err.fieldErrors);
      else if (err.status === 409) setErrors({ name: err.message });
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      const res = await api(`/categories/${toDelete.id}`, { method: 'DELETE' });
      setNotice(`Deleted "${toDelete.name}".${res.movedExpenses ? ` ${res.movedExpenses} expense(s) moved to Uncategorized.` : ''}`);
      if (form.id === toDelete.id) setForm(EMPTY);
      setToDelete(null);
      await load();
    } catch (err) {
      setError(err.message);
      setToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  if (!categories) return error ? <Alert>{error}</Alert> : <Spinner />;

  const withBudget = categories.filter((c) => c.monthlyBudget);
  const totalBudget = withBudget.reduce((s, c) => s + c.monthlyBudget, 0);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Categories &amp; Budgets</h1>
          <p className="muted">
            Spending shown for {monthLabel(currentMonth())}. Total monthly budget: <strong>{formatMoney(totalBudget, cur)}</strong>
          </p>
        </div>
      </div>

      <Alert type="success" onClose={() => setNotice('')}>
        {notice}
      </Alert>
      <Alert onClose={() => setError('')}>{error}</Alert>

      <div className="split">
        <ul className="cat-list" aria-label="Your categories">
          {categories.map((c) => {
            const s = spent[c.id] || 0;
            const over = c.monthlyBudget && s > c.monthlyBudget;
            return (
              <li key={c.id} className={`card cat-item ${form.id === c.id ? 'selected' : ''}`}>
                <div className="cat-top">
                  <span className="cat-name">
                    <span className="swatch" style={{ background: c.color }} aria-hidden="true" />
                    {c.name}
                  </span>
                  <span className="small">
                    {formatMoney(s, cur)} / {c.monthlyBudget ? formatMoney(c.monthlyBudget, cur) : <span className="muted">no budget</span>}
                  </span>
                </div>
                <BudgetBar spent={s} budget={c.monthlyBudget} label={`${c.name} budget used`} />
                {over && <div className="small status-over">⚠ Over budget by {formatMoney(s - c.monthlyBudget, cur)}</div>}
                <div className="cat-actions">
                  <span className="muted small">{c.expenseCount} expense{c.expenseCount === 1 ? '' : 's'}</span>
                  <span>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => edit(c)} aria-label={`Edit ${c.name}`}>
                      Edit
                    </button>
                    {c.name !== 'Uncategorized' && (
                      <button type="button" className="btn btn-danger-ghost btn-sm" onClick={() => setToDelete(c)} aria-label={`Delete ${c.name}`}>
                        Delete
                      </button>
                    )}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>

        <form className="card form sticky" onSubmit={handleSubmit} noValidate aria-labelledby="cat-form-title">
          <h2 id="cat-form-title">{form.id ? 'Edit category' : 'New category'}</h2>
          <Field label="Name" htmlFor="cat-name" error={errors.name} required>
            <input id="cat-name" maxLength={30} value={form.name} onChange={set('name')} disabled={form.name === 'Uncategorized' && Boolean(form.id)} />
          </Field>
          <fieldset className="field">
            <legend>Color</legend>
            <div className="swatches">
              {CATEGORY_COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  className={`swatch-btn ${form.color === col ? 'on' : ''}`}
                  style={{ background: col }}
                  onClick={() => setForm((f) => ({ ...f, color: col }))}
                  aria-label={`Color ${col}`}
                  aria-pressed={form.color === col}
                />
              ))}
              <input type="color" value={form.color} onChange={set('color')} aria-label="Custom color" />
            </div>
          </fieldset>
          <Field label={`Monthly budget (${cur})`} htmlFor="cat-budget" error={errors.monthlyBudget} hint="Leave empty for no budget.">
            <input id="cat-budget" inputMode="decimal" value={form.monthlyBudget} onChange={set('monthlyBudget')} placeholder="e.g. 200" />
          </Field>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : form.id ? 'Save changes' : 'Add category'}
            </button>
            {form.id && (
              <button type="button" className="btn btn-ghost" onClick={() => setForm(EMPTY)}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <ConfirmDialog open={Boolean(toDelete)} title={`Delete "${toDelete?.name}"?`} busy={deleting} onCancel={() => setToDelete(null)} onConfirm={confirmDelete}>
        <p>
          {toDelete?.expenseCount
            ? `Its ${toDelete.expenseCount} expense(s) will be moved to "Uncategorized". No expenses are deleted.`
            : 'This category has no expenses.'}
        </p>
      </ConfirmDialog>
    </>
  );
}
