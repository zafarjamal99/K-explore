import React, { useState } from 'react';
import { apiData, apiRequest, ApiError } from '../services/api';
import PlatformDialog from './PlatformDialog';

export interface AccountProfile {
  id: string;
  name: string;
  email: string;
  role: 'CUSTOMER' | 'ORGANIZER' | 'CHECK_IN_STAFF' | 'ADMIN' | 'SUPER_ADMIN';
  verifiedAt: string | null;
}

interface Props {
  account: AccountProfile | null;
  onAccountChange: (account: AccountProfile | null) => void;
  onClose: () => void;
}

export default function AccountDialog({ account, onAccountChange, onClose }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setNotice(null);
    try {
      const profile = await apiData<AccountProfile>(`/auth/${account ? 'me' : mode}`, {
        method: account ? 'PATCH' : 'POST',
        body: input,
      });
      onAccountChange(profile);
      if (account) setNotice({ text: 'Account details updated.', error: false });
    } catch (error) {
      setNotice({ text: error instanceof ApiError ? error.message : 'The account service is unavailable.', error: true });
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    setNotice(null);
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
      onAccountChange(null);
      onClose();
    } catch {
      setNotice({ text: 'Sign-out failed. Try again.', error: true });
    } finally {
      setBusy(false);
    }
  }

  const title = account ? 'Account' : mode === 'login' ? 'Sign in' : 'Create your account';
  return (
    <PlatformDialog title={title} onClose={onClose}>
      <form key={account?.id ?? mode} onSubmit={submit} className="platform-form">
        {(account || mode === 'register') && (
          <label>Name<input name="name" autoComplete="name" defaultValue={account?.name} minLength={2} maxLength={120} required /></label>
        )}
        {account ? <p>{account.email}<br />Account ID <code>{account.id}</code></p> : (
          <>
            <label>Email<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
            <label>Password<input name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'register' ? 15 : 1} maxLength={128} required /></label>
          </>
        )}
        {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
        <div className="platform-actions">
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Please wait…' : account ? 'Save changes' : title}</button>
          {account ? (
            <button type="button" className="btn btn-secondary" onClick={logout} disabled={busy}>Sign out</button>
          ) : (
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => {
              setNotice(null);
              setMode(mode === 'login' ? 'register' : 'login');
            }}>{mode === 'login' ? 'Create an account' : 'Back to sign in'}</button>
          )}
        </div>
      </form>
    </PlatformDialog>
  );
}
