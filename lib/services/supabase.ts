import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Public values only. Set these in Vercel (and .env.local for dev):
//   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
// Without them the game falls back to browser-only guest play.
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let client: SupabaseClient | null | undefined;

export function cloudEnabled() { return !!(URL && KEY); }

export function supabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  client = URL && KEY && typeof window !== 'undefined'
    ? createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } })
    : null;
  return client;
}

export const googleEnabled = process.env.NEXT_PUBLIC_AUTH_GOOGLE === '1';
