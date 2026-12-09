// Signed-in accounts and server saves on Supabase. Every call is a no-op (or throws a
// friendly error) when Supabase isn't configured, so guest play keeps working.
import type { GameState } from '../game/types.ts';
import { earnedNetWorth, migrate } from '../game/engine.ts';
import type { Account } from './types.ts';
import { supabase } from './supabase.ts';

function sb() {
  const c = supabase();
  if (!c) throw new Error('Online accounts are not set up on this server yet. Play as a guest for now.');
  return c;
}

function friendly(msg: string) {
  if (/invalid login/i.test(msg)) return 'Wrong email or password.';
  if (/already registered/i.test(msg)) return 'That email already has an account. Sign in instead.';
  if (/email not confirmed/i.test(msg)) return 'Confirm your email first. Check your inbox for the link.';
  if (/rate limit/i.test(msg)) return 'Too many tries. Wait a minute and try again.';
  return msg;
}

/** The signed-in player, or null. */
export async function cloudAccount(): Promise<Account | null> {
  const c = supabase();
  if (!c) return null;
  const { data } = await c.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;
  const { data: prof } = await c.from('profiles').select('display_name, age_confirmed, created_at').eq('id', user.id).maybeSingle();
  const meta = user.user_metadata ?? {};
  const provider = user.app_metadata?.provider === 'google' ? 'google' : 'email';
  return {
    id: user.id,
    displayName: prof?.display_name ?? meta.display_name ?? meta.full_name ?? user.email?.split('@')[0] ?? 'Player',
    provider,
    ageConfirmed: prof?.age_confirmed ?? meta.age_confirmed === true,
    createdAt: Date.parse(prof?.created_at ?? user.created_at),
    email: user.email ?? undefined,
  };
}

export function onAuthChange(cb: (userId: string | null) => void) {
  const c = supabase();
  if (!c) return () => {};
  const { data } = c.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') setTimeout(() => cb(session?.user.id ?? null), 0);
  });
  return () => data.subscription.unsubscribe();
}

export async function signUp(input: { email: string; password: string; displayName: string; adult: boolean }) {
  if (!input.adult) throw new Error('SimLife NYC is for players 18 and over.');
  if (input.password.length < 8) throw new Error('Use a password with at least 8 characters.');
  const { data, error } = await sb().auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      data: { display_name: input.displayName.trim().slice(0, 20), age_confirmed: true },
      emailRedirectTo: window.location.origin,
    },
  });
  if (error) throw new Error(friendly(error.message));
  return { needsConfirm: !data.session };
}

export async function signIn(email: string, password: string) {
  const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(friendly(error.message));
}

export async function sendSignInLink(email: string) {
  const { error } = await sb().auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false, emailRedirectTo: window.location.origin } });
  if (error) throw new Error(friendly(error.message));
}

export async function signInWithGoogle() {
  const { error } = await sb().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } });
  if (error) throw new Error(friendly(error.message));
}

/** Google sign-ups skip the sign-up form, so they confirm 18+ here once. */
export async function confirmAdult(displayName: string) {
  const c = sb();
  const { data } = await c.auth.getUser();
  if (!data.user) throw new Error('Not signed in.');
  const { error } = await c.from('profiles').update({ age_confirmed: true, display_name: displayName.trim().slice(0, 20) || 'Player' }).eq('id', data.user.id);
  if (error) throw new Error(friendly(error.message));
}

export async function cloudSignOut() { await supabase()?.auth.signOut(); }

export async function loadCloudSave(userId: string): Promise<GameState | null> {
  const { data, error } = await sb().from('saves').select('state').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(friendly(error.message));
  return data ? migrate(data.state as GameState) : null;
}

export async function writeCloudSave(userId: string, s: GameState) {
  const { error } = await sb().from('saves').upsert({
    user_id: userId,
    state: s,
    game_time: Math.floor(s.time),
    earned_net_worth: Math.floor(earnedNetWorth(s)),
  });
  if (error) throw new Error(friendly(error.message));
}

export async function deleteCloudSave(userId: string) {
  await supabase()?.from('saves').delete().eq('user_id', userId);
}
