'use client';
import { useState } from 'react';
import type { Account } from '@/lib/services/types';
import { services } from '@/lib/services';
import { Skyline } from './Skyline';

export function AgeGate({ onDone }: { onDone: (a: Account) => void }) {
  const [name, setName] = useState('');
  const [adult, setAdult] = useState(false);
  const [rules, setRules] = useState(false);
  const [err, setErr] = useState('');
  return (
    <div className="app">
      <div className="hero">
        <h1 className="brand">SimLife <span>NYC</span></h1>
        <p className="muted">Rent's due Friday. The city never sleeps. Neither do you.</p>
        <Skyline />
      </div>
      <div className="screen">
        <div className="card stack">
          <h2>Create your account</h2>
          <label className="stack small">
            <span className="muted">Display name (what other players see)</span>
            <input className="text-input" value={name} maxLength={20} onChange={e => setName(e.target.value)} placeholder="e.g. BKHustler" />
          </label>
          <label className="row small"><input type="checkbox" checked={adult} onChange={e => setAdult(e.target.checked)} /> I am 18 or older.</label>
          <label className="row small"><input type="checkbox" checked={rules} onChange={e => setRules(e.target.checked)} /> I will follow the community rules: no harassment, no sharing personal info, no trading City Bucks for real money.</label>
          {err && <div className="bad small">{err}</div>}
          <button
            className="btn primary"
            disabled={!adult || !rules || !name.trim()}
            onClick={() => { try { onDone(services().auth.signInAsGuest(name, adult)); } catch (e) { setErr((e as Error).message); } }}
          >
            Play as guest
          </button>
          <div className="row">
            <button className="btn small grow" disabled title="Coming in v0.2">Email sign-in (soon)</button>
            <button className="btn small grow" disabled title="Coming in v0.2">Google (soon)</button>
          </div>
          <p className="tiny muted">Guest progress is saved in this browser only. City Bucks have no cash value and cannot be withdrawn.</p>
        </div>
      </div>
    </div>
  );
}
