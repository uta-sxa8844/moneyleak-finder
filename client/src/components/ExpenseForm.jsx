import { useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import { CURRENCIES, PAYMENT_METHODS } from '../utils/constants';
import { formatMoney, todayStr } from '../utils/format';
import { Alert, Field } from './ui';

const LAST_KEY = 'mlf_last_expense_defaults';
const loadLast = () => {
  try {
    return JSON.parse(localStorage.getItem(LAST_KEY)) || {};
  } catch {
    return {};
  }
};

/** Client-side checks (the server checks the same rules again). */
function validate(v) {
  const e = {};
  const amount = Number(v.amount);
  if (v.amount === '' || Number.isNaN(amount)) e.amount = 'Enter an amount.';
  else if (amount <= 0) e.amount = 'Amount must be greater than 0.';
  else if (amount > 1e9) e.amount = 'Amount is too large.';
  else if (!/^\d+(\.\d{1,2})?$/.test(String(v.amount).trim())) e.amount = 'Use at most 2 decimal places.';
  if (!v.date) e.date = 'Choose a date.';
  else if (v.date > todayStr()) e.date = 'Date cannot be in the future.';
  else if (v.date < '2000-01-01') e.date = 'Date must be in the year 2000 or later.';
  if (!v.categoryId) e.categoryId = 'Choose a category.';
  if (v.description.length > 100) e.description = 'Description must be 100 characters or fewer.';
  if (v.notes.length > 500) e.notes = 'Notes must be 500 characters or fewer.';
  if (v.manualRate && !(Number(v.exchangeRate) > 0)) e.exchangeRate = 'Enter a rate greater than 0.';
  return e;
}

/**
 * Used for both "Add Expense" and "Edit Expense".
 * onSubmit(payload) should return a promise; server validation errors are shown next to the fields.
 */
export default function ExpenseForm({ initial, categories, homeCurrency, onSubmit, submitLabel = 'Save Expense', onCancel }) {
  const last = loadLast();
  const [values, setValues] = useState(() => ({
    amount: initial ? String(initial.amount) : '',
    currency: initial?.currency || homeCurrency,
    date: initial?.date || todayStr(),
    categoryId: initial?.category?.id || (categories.some((c) => c.id === last.categoryId) ? last.categoryId : ''),
    description: initial?.description || '',
    paymentMethod: initial?.paymentMethod || last.paymentMethod || 'Debit card',
    notes: initial?.notes || '',
    manualRate: false,
    exchangeRate: initial && initial.currency !== homeCurrency ? String(initial.exchangeRate) : '',
  }));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [rate, setRate] = useState({ status: 'idle', value: null, message: '' });

  const foreign = values.currency !== homeCurrency;
  const set = (field) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((er) => ({ ...er, [field]: undefined }));
  };

  // Live conversion preview: ask our API for the rate when currency or date changes.
  useEffect(() => {
    if (!foreign || !values.date) {
      setRate({ status: 'idle', value: null, message: '' });
      return undefined;
    }
    let cancelled = false;
    setRate((r) => ({ ...r, status: 'loading' }));
    const t = setTimeout(() => {
      api('/rates', { query: { from: values.currency, to: homeCurrency, date: values.date } })
        .then((d) => !cancelled && setRate({ status: 'ok', value: d.rate, message: '' }))
        .catch((err) => {
          if (cancelled) return;
          setRate({ status: 'error', value: null, message: err.message });
          setValues((v) => ({ ...v, manualRate: true }));
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [foreign, values.currency, values.date, homeCurrency]);

  const effectiveRate = values.manualRate ? Number(values.exchangeRate) : rate.value;
  const preview = foreign && Number(values.amount) > 0 && effectiveRate > 0 ? Number(values.amount) * effectiveRate : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length) return;

    const payload = {
      amount: Number(values.amount),
      currency: values.currency,
      date: values.date,
      categoryId: values.categoryId,
      description: values.description.trim(),
      paymentMethod: values.paymentMethod,
      notes: values.notes.trim(),
    };
    if (foreign && values.manualRate) payload.exchangeRate = Number(values.exchangeRate);

    setSaving(true);
    try {
      await onSubmit(payload);
      try {
        localStorage.setItem(LAST_KEY, JSON.stringify({ categoryId: values.categoryId, paymentMethod: values.paymentMethod }));
      } catch {
        /* ignore */
      }
    } catch (err) {
      if (err instanceof ApiError && err.errors.length) setErrors(err.fieldErrors);
      setFormError(err.message);
      if (err.status === 502) setValues((v) => ({ ...v, manualRate: true }));
    } finally {
      setSaving(false);
    }
  };

  const describedBy = (f) => (errors[f] ? `${f}-error` : undefined);

  return (
    <form className="card form" onSubmit={handleSubmit} noValidate>
      <Alert onClose={() => setFormError('')}>{formError}</Alert>

      <div className="row">
        <Field label="Amount" htmlFor="amount" error={errors.amount} required>
          <input
            id="amount"
            inputMode="decimal"
            placeholder="0.00"
            value={values.amount}
            onChange={set('amount')}
            aria-invalid={Boolean(errors.amount)}
            aria-describedby={describedBy('amount')}
            autoFocus={!initial}
          />
        </Field>
        <Field label="Currency" htmlFor="currency">
          <select id="currency" value={values.currency} onChange={set('currency')}>
            {!CURRENCIES.some(([c]) => c === homeCurrency) && <option value={homeCurrency}>{homeCurrency}</option>}
            {CURRENCIES.map(([code, name]) => (
              <option key={code} value={code}>
                {code} – {name}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {foreign && (
        <div className="convert-box" aria-live="polite">
          {rate.status === 'loading' && !values.manualRate && <span className="muted">Getting exchange rate…</span>}
          {rate.status === 'ok' && !values.manualRate && (
            <span>
              1 {values.currency} = {rate.value.toFixed(4)} {homeCurrency}
              {preview !== null && (
                <>
                  {' '}
                  → <strong>{formatMoney(preview, homeCurrency)}</strong>
                </>
              )}
              <span className="muted small"> (Frankfurter API)</span>
            </span>
          )}
          {rate.status === 'error' && <div className="field-error">{rate.message}</div>}
          <label className="check">
            <input type="checkbox" checked={values.manualRate} onChange={set('manualRate')} /> Enter the exchange rate myself
          </label>
          {values.manualRate && (
            <Field label={`1 ${values.currency} = ? ${homeCurrency}`} htmlFor="exchangeRate" error={errors.exchangeRate}>
              <input id="exchangeRate" inputMode="decimal" value={values.exchangeRate} onChange={set('exchangeRate')} placeholder="e.g. 1.08" />
            </Field>
          )}
          {values.manualRate && preview !== null && (
            <div>
              Converted: <strong>{formatMoney(preview, homeCurrency)}</strong>
            </div>
          )}
        </div>
      )}

      <div className="row">
        <Field label="Date" htmlFor="date" error={errors.date} required>
          <input
            id="date"
            type="date"
            max={todayStr()}
            value={values.date}
            onChange={set('date')}
            aria-invalid={Boolean(errors.date)}
            aria-describedby={describedBy('date')}
          />
        </Field>
        <Field label="Category" htmlFor="categoryId" error={errors.categoryId} required>
          <select
            id="categoryId"
            value={values.categoryId}
            onChange={set('categoryId')}
            aria-invalid={Boolean(errors.categoryId)}
            aria-describedby={describedBy('categoryId')}
          >
            <option value="">Choose a category…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Description" htmlFor="description" error={errors.description} hint="e.g. Starbucks, Rent, Uber. Repeated descriptions help find money leaks.">
        <input id="description" maxLength={100} value={values.description} onChange={set('description')} placeholder="What was it?" />
      </Field>

      <Field label="Payment method" htmlFor="paymentMethod">
        <select id="paymentMethod" value={values.paymentMethod} onChange={set('paymentMethod')}>
          {PAYMENT_METHODS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </Field>

      <Field label="Notes" htmlFor="notes" error={errors.notes}>
        <textarea id="notes" rows={3} maxLength={500} value={values.notes} onChange={set('notes')} placeholder="Optional" />
      </Field>

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving…' : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
