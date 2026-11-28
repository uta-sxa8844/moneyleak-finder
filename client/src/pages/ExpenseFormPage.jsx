import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import ExpenseForm from '../components/ExpenseForm';
import { Alert, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';

/** /expenses/new and /expenses/:id/edit */
export default function ExpenseFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { user } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState(null);
  const [expense, setExpense] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const requests = [api('/categories')];
    if (isEdit) requests.push(api(`/expenses/${id}`));
    Promise.all(requests)
      .then(([c, e]) => {
        setCategories(c.categories);
        if (e) setExpense(e.expense);
      })
      .catch((err) => setError(err.status === 404 ? 'This expense was not found. It may have been deleted.' : err.message));
  }, [id, isEdit]);

  const create = async (payload) => {
    await api('/expenses', { method: 'POST', body: payload });
    navigate('/expenses', { state: { notice: 'Expense added.' } });
  };

  const update = async (payload) => {
    await api(`/expenses/${id}`, { method: 'PUT', body: payload });
    navigate('/expenses', { state: { notice: 'Expense updated.' } });
  };

  return (
    <>
      <div className="page-head">
        <h1>{isEdit ? 'Edit Expense' : 'Add Expense'}</h1>
        <Link to="/expenses" className="btn btn-ghost">
          ← Back to expenses
        </Link>
      </div>

      <Alert>{error}</Alert>
      {!error && (!categories || (isEdit && !expense)) && <Spinner />}

      {categories && (!isEdit || expense) && (
        <div className="narrow-page">
          <ExpenseForm
            initial={expense}
            categories={categories}
            homeCurrency={user.homeCurrency}
            submitLabel={isEdit ? 'Update Expense' : 'Save Expense'}
            onSubmit={isEdit ? update : create}
            onCancel={() => navigate('/expenses')}
          />
          {!isEdit && (
            <p className="muted small center">
              Tip: your last category and payment method are remembered, so the next expense is faster to add.
            </p>
          )}
        </div>
      )}
    </>
  );
}
