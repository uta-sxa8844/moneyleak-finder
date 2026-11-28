import { useState } from 'react';
import { api, ApiError } from '../api';
import { Alert, Field } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { CURRENCIES } from '../utils/constants';
import { formatDate } from '../utils/format';

export default function Settings() {
  const { user, setUser } = useAuth();

  const [profile, setProfile] = useState({ name: user.name, homeCurrency: user.homeCurrency });
  const [pErrors, setPErrors] = useState({});
  const [pMsg, setPMsg] = useState({ type: '', text: '' });
  const [pBusy, setPBusy] = useState(false);

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwErrors, setPwErrors] = useState({});
  const [pwMsg, setPwMsg] = useState({ type: '', text: '' });
  const [pwBusy, setPwBusy] = useState(false);

  const saveProfile = async (e) => {
    e.preventDefault();
    setPMsg({ type: '', text: '' });
    if (!profile.name.trim()) return setPErrors({ name: 'Name cannot be empty.' });
    setPErrors({});
    setPBusy(true);
    try {
      const { user: updated } = await api('/users/me', { method: 'PUT', body: { name: profile.name.trim(), homeCurrency: profile.homeCurrency } });
      setUser(updated);
      setPMsg({ type: 'success', text: 'Profile saved.' });
    } catch (err) {
      if (err instanceof ApiError && err.errors.length) setPErrors(err.fieldErrors);
      setPMsg({ type: 'error', text: err.message });
      setProfile((p) => ({ ...p, homeCurrency: user.homeCurrency }));
    } finally {
      setPBusy(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setPwMsg({ type: '', text: '' });
    const found = {};
    if (!pw.currentPassword) found.currentPassword = 'Enter your current password.';
    if (pw.newPassword.length < 8) found.newPassword = 'Password must be at least 8 characters.';
    else if (!/[A-Za-z]/.test(pw.newPassword) || !/\d/.test(pw.newPassword)) found.newPassword = 'Password must include a letter and a number.';
    if (pw.confirm !== pw.newPassword) found.confirm = 'Passwords do not match.';
    setPwErrors(found);
    if (Object.keys(found).length) return;
    setPwBusy(true);
    try {
      await api('/users/me/password', { method: 'PUT', body: { currentPassword: pw.currentPassword, newPassword: pw.newPassword } });
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      setPwMsg({ type: 'success', text: 'Password changed.' });
    } catch (err) {
      if (err instanceof ApiError && err.errors.length) setPwErrors(err.fieldErrors);
      setPwMsg({ type: 'error', text: err.message });
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="muted">
            {user.email} · member since {formatDate(user.createdAt?.slice(0, 10))}
          </p>
        </div>
      </div>

      <div className="grid-2 align-start">
        <form className="card form" onSubmit={saveProfile} noValidate aria-labelledby="profile-title">
          <h2 id="profile-title">Profile</h2>
          <Alert type={pMsg.type} onClose={() => setPMsg({ type: '', text: '' })}>
            {pMsg.text}
          </Alert>
          <Field label="Name" htmlFor="s-name" error={pErrors.name} required>
            <input id="s-name" maxLength={50} value={profile.name} onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))} />
          </Field>
          <Field label="Home currency" htmlFor="s-cur" error={pErrors.homeCurrency} hint="Can only be changed before you add expenses.">
            <select id="s-cur" value={profile.homeCurrency} onChange={(e) => setProfile((p) => ({ ...p, homeCurrency: e.target.value }))}>
              {CURRENCIES.map(([code, name]) => (
                <option key={code} value={code}>
                  {code} – {name}
                </option>
              ))}
            </select>
          </Field>
          <button type="submit" className="btn btn-primary" disabled={pBusy}>
            {pBusy ? 'Saving…' : 'Save profile'}
          </button>
        </form>

        <form className="card form" onSubmit={savePassword} noValidate aria-labelledby="pw-title">
          <h2 id="pw-title">Change password</h2>
          <Alert type={pwMsg.type} onClose={() => setPwMsg({ type: '', text: '' })}>
            {pwMsg.text}
          </Alert>
          <Field label="Current password" htmlFor="s-cur-pw" error={pwErrors.currentPassword} required>
            <input id="s-cur-pw" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw((p) => ({ ...p, currentPassword: e.target.value }))} />
          </Field>
          <Field label="New password" htmlFor="s-new-pw" error={pwErrors.newPassword} hint="At least 8 characters with a letter and a number." required>
            <input id="s-new-pw" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))} />
          </Field>
          <Field label="Confirm new password" htmlFor="s-conf-pw" error={pwErrors.confirm} required>
            <input id="s-conf-pw" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} />
          </Field>
          <button type="submit" className="btn btn-primary" disabled={pwBusy}>
            {pwBusy ? 'Saving…' : 'Change password'}
          </button>
        </form>
      </div>
    </>
  );
}
