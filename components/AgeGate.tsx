'use client';
import { useState } from 'react';
import type { Account } from '@/lib/services/types';
import { services } from '@/lib/services';
import { cloudEnabled, googleEnabled } from '@/lib/services/supabase';
import { confirmAdult, sendSignInLink, signIn, signInWithGoogle, signUp } from '@/lib/services/cloud';
import { Skyline } from './Skyline';

type Tab = 'signin' | 'signup' | 'guest';

const RULES = 'I will follow the community rules: no harassment, no sharing personal info, no trading City Bucks for real money.';

function Hero() {
  return (
    <div className="hero">
      <h1 className="brand">SimLife <span>NYC</span></h1>
      <p>Rent&apos;s due Friday. The city never sleeps. Neither do you.</p>
      <Skyline />
    </div>
  );
}

export function AgeGate({ onGuest }: { onGuest: (a: Account) => void }) {
  const online = cloudEnabled();
  const [tab, setTab] = useState<Tab>(online ? 'signup' : 'guest');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adult, setAdult] = useState(false);
  const [rules, setRules] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setErr(''); setNote(''); setBusy(true);
    try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());
  const consent = (
    <>
      <label className="row small"><input type="checkbox" checked={adult} onChange={e => setAdult(e.target.checked)} /> I am 18 or older.</label>
      <label className="row small"><input type="checkbox" checked={rules} onChange={e => setRules(e.target.checked)} /> {RULES}</label>
    </>
  );

  return (
    <div className="app">
      <Hero />
      <div className="screen">
        <div className="card stack">
          {online && (
            <div className="tabs" role="tablist">
              {([['signup', 'New player'], ['signin', 'Sign in'], ['guest', 'Guest']] as [Tab, string][]).map(([k, l]) => (
                <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setErr(''); setNote(''); }}>{l}</button>
              ))}
            </div>
          )}

          {tab === 'signup' && (
            <form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => {
              const r = await signUp({ email, password, displayName: name, adult });
              if (r.needsConfirm) setNote(`Almost there. We sent a confirmation link to ${email.trim()}. Open it on this device to start playing.`);
            }); }}>
              <h2>Create your account</h2>
              <label className="stack small"><span className="muted">Display name (what other players see)</span>
                <input className="text-input" value={name} maxLength={20} onChange={e => setName(e.target.value)} placeholder="e.g. BKHustler" autoComplete="nickname" /></label>
              <label className="stack small"><span className="muted">Email</span>
                <input className="text-input" type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></label>
              <label className="stack small"><span className="muted">Password (8+ characters)</span>
                <input className="text-input" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" minLength={8} /></label>
              {consent}
              <button className="btn primary" type="submit" disabled={busy || !adult || !rules || !name.trim() || !emailOk || password.length < 8}>{busy ? 'Creating...' : 'Create account'}</button>
              <p className="tiny muted">Your life saves to your account, so you can pick up on any device.</p>
            </form>
          )}

          {tab === 'signin' && (
            <form className="stack" onSubmit={e => { e.preventDefault(); void run(() => signIn(email, password)); }}>
              <h2>Welcome back</h2>
              <label className="stack small"><span className="muted">Email</span>
                <input className="text-input" type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></label>
              <label className="stack small"><span className="muted">Password</span>
                <input className="text-input" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" /></label>
              <button className="btn primary" type="submit" disabled={busy || !emailOk || !password}>{busy ? 'Signing in...' : 'Sign in'}</button>
              <button className="btn small" type="button" disabled={busy || !emailOk} onClick={() => void run(async () => { await sendSignInLink(email); setNote(`Check ${email.trim()} for a sign-in link.`); })}>Forgot password? Email me a sign-in link</button>
            </form>
          )}

          {tab === 'guest' && (
            <div className="stack">
              <h2>{online ? 'Play as a guest' : 'Create your account'}</h2>
              <label className="stack small"><span className="muted">Display name (what other players see)</span>
                <input className="text-input" value={name} maxLength={20} onChange={e => setName(e.target.value)} placeholder="e.g. BKHustler" /></label>
              {consent}
              <button className="btn primary" disabled={!adult || !rules || !name.trim()}
                onClick={() => { try { onGuest(services().auth.signInAsGuest(name, adult)); } catch (e) { setErr((e as Error).message); } }}>
                Play as guest
              </button>
              <p className="tiny muted">Guest progress is saved in this browser only.{online ? ' You can create an account later from Settings and keep your life.' : ''}</p>
            </div>
          )}

          {online && googleEnabled && tab !== 'guest' && (
            <button className="btn" disabled={busy} style={{ textAlign: 'center' }} onClick={() => void run(signInWithGoogle)}>Continue with Google</button>
          )}
          {note && <div className="notice good small">{note}</div>}
          {err && <div className="notice bad small">{err}</div>}
          <p className="tiny muted">SimLife NYC is for adults 18+. City Bucks have no cash value and cannot be withdrawn.</p>
        </div>
      </div>
    </div>
  );
}

/** Shown once to players who signed in with Google and haven't confirmed they're 18+. */
export function ConfirmAdult({ account, onDone, onCancel }: { account: Account; onDone: () => void; onCancel: () => void }) {
  const [name, setName] = useState(account.displayName);
  const [adult, setAdult] = useState(false);
  const [rules, setRules] = useState(false);
  const [err, setErr] = useState('');
  return (
    <div className="app">
      <Hero />
      <div className="screen">
        <div className="card stack">
          <h2>One more thing</h2>
          <label className="stack small"><span className="muted">Display name</span>
            <input className="text-input" value={name} maxLength={20} onChange={e => setName(e.target.value)} /></label>
          <label className="row small"><input type="checkbox" checked={adult} onChange={e => setAdult(e.target.checked)} /> I am 18 or older.</label>
          <label className="row small"><input type="checkbox" checked={rules} onChange={e => setRules(e.target.checked)} /> {RULES}</label>
          {err && <div className="notice bad small">{err}</div>}
          <button className="btn primary" disabled={!adult || !rules || !name.trim()} onClick={() => confirmAdult(name).then(onDone, e => setErr((e as Error).message))}>Continue</button>
          <button className="btn small" onClick={onCancel}>Sign out</button>
        </div>
      </div>
    </div>
  );
}
