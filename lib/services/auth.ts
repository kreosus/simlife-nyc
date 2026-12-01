import type { Account, AuthService } from './types.ts';

const KEY = 'simlife-nyc-account-v1';

/** Guest accounts stored in the browser. Replace with Supabase Auth or Auth.js in v0.2. */
export class LocalAuth implements AuthService {
  current(): Account | null {
    try { const raw = localStorage.getItem(KEY); return raw ? (JSON.parse(raw) as Account) : null; } catch { return null; }
  }
  signInAsGuest(displayName: string, ageConfirmed: boolean): Account {
    if (!ageConfirmed) throw new Error('SimLife NYC is for players 18 and over.');
    const acct: Account = {
      id: `guest-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
      displayName: displayName.trim().slice(0, 20) || 'Guest',
      provider: 'guest',
      ageConfirmed: true,
      createdAt: Date.now(),
    };
    try { localStorage.setItem(KEY, JSON.stringify(acct)); } catch { /* private mode */ }
    return acct;
  }
  signOut() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } }
}
