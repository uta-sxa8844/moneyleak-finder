import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../api';
import { useAuth } from '../context/AuthContext';
import { Alert, Field } from '../components/ui';
import { CURRENCIES } from '../utils/constants';

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(mode, v) {
  const e = {};
  if (mode === 'register' && !v.name.trim()) e.name = 'Enter your name.';
  if (!EMAIL_RX.test(v.email.trim())) e.email = 'Enter a valid email address.';
  if (mode === 'login') {
    if (!v.password) e.password = 'Enter your password.';
  } else {
    if (v.password.length < 8) e.password = 'Password must be at least 8 characters.';
    else if (!/[A-Za-z]/.test(v.password) || !/\d/.test(v.password)) e.password = 'Password must include a letter and a number.';
    if (v.confirm !== v.password) e.confirm = 'Passwords do not match.';
  }
  return e;
}

/** Login and Register share one page with two tabs. */
export default function AuthPage({ mode }) {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [values, setValues] = useState({ name: '', email: '', password: '', confirm: '', homeCurrency: 'USD' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const goTo = location.state?.from || '/dashboard';
  if (user) return <Navigate to={goTo} replace />;

  const set = (f) => (e) => {
    setValues((v) => ({ ...v, [f]: e.target.value }));
    if (errors[f]) setErrors((er) => ({ ...er, [f]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    const found = validate(mode, values);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      if (mode === 'login') await login(values.email.trim(), values.password);
      else
        await register({
          name: values.name.trim(),
          email: values.email.trim(),
          password: values.password,
          homeCurrency: values.homeCurrency,
        });
      navigate(goTo, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.errors.length) setErrors(err.fieldErrors);
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const isLogin = mode === 'login';
  return (
    <div className="auth-page">
      <main className="auth-card card">
        <h1 className="auth-brand">
          <span aria-hidden="true">💧</span> MoneyLeak Finder
        </h1>
        <p className="muted center">Find where your money is leaking.</p>

        <div className="tabs" role="tablist" aria-label="Login or register">
          <Link to="/login" role="tab" aria-selected={isLogin} className={`tab ${isLogin ? 'active' : ''}`} state={location.state}>
            Log in
          </Link>
          <Link to="/register" role="tab" aria-selected={!isLogin} className={`tab ${!isLogin ? 'active' : ''}`} state={location.state}>
            Create account
          </Link>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <Alert onClose={() => setFormError('')}>{formError}</Alert>
          {!isLogin && (
            <Field label="Name" htmlFor="name" error={errors.name} required>
              <input id="name" autoComplete="name" value={values.name} onChange={set('name')} aria-invalid={Boolean(errors.name)} />
            </Field>
          )}
          <Field label="Email" htmlFor="email" error={errors.email} required>
            <input id="email" type="email" autoComplete="email" value={values.email} onChange={set('email')} aria-invalid={Boolean(errors.email)} />
          </Field>
          <Field label="Password" htmlFor="password" error={errors.password} hint={!isLogin ? 'At least 8 characters with a letter and a number.' : undefined} required>
            <input
              id="password"
              type="password"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              value={values.password}
              onChange={set('password')}
              aria-invalid={Boolean(errors.password)}
            />
          </Field>
          {!isLogin && (
            <>
              <Field label="Confirm password" htmlFor="confirm" error={errors.confirm} required>
                <input id="confirm" type="password" autoComplete="new-password" value={values.confirm} onChange={set('confirm')} aria-invalid={Boolean(errors.confirm)} />
              </Field>
              <Field label="Home currency" htmlFor="homeCurrency" hint="Totals and budgets are shown in this currency.">
                <select id="homeCurrency" value={values.homeCurrency} onChange={set('homeCurrency')}>
                  {CURRENCIES.map(([code, name]) => (
                    <option key={code} value={code}>
                      {code} – {name}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Please wait…' : isLogin ? 'Log in' : 'Create account'}
          </button>
        </form>
      </main>
    </div>
  );
}
