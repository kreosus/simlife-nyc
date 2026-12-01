import type { ModerationResult, ModerationService, Report } from './types.ts';

// Small local filter. The server version adds a maintained word list, a
// text-moderation API, rate limits and a human review queue.
const BLOCKED = ['fuck', 'shit', 'bitch', 'cunt', 'retard', 'faggot', 'nigger', 'kys', 'kill yourself'];
const RMT = [/\b(venmo|cash\s?app|cashapp|paypal|zelle|crypto|btc|usdt)\b/i, /\b(sell|buy)(ing)?\s+(city\s*)?bucks\b/i, /\breal\s+money\b/i];
const PII = [/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/, /[\w.+-]+@[\w-]+\.[\w.]+/];

export function checkText(text: string): ModerationResult {
  const t = text.trim().slice(0, 280);
  if (!t) return { ok: false, clean: '', reason: 'Empty message' };
  if (RMT.some(r => r.test(t))) return { ok: false, clean: '', reason: 'Trading City Bucks for real money is not allowed.' };
  if (PII.some(r => r.test(t))) return { ok: false, clean: '', reason: 'For your safety, phone numbers and emails are blocked in chat.' };
  let clean = t;
  let hits = 0;
  for (const w of BLOCKED) {
    const re = new RegExp(w.replace(/\s/g, '\\s*'), 'gi');
    clean = clean.replace(re, m => { hits += 1; return '*'.repeat(m.length); });
  }
  if (hits >= 3) return { ok: false, clean: '', reason: 'Message blocked by the chat filter.' };
  return { ok: true, clean };
}

export class LocalModeration implements ModerationService {
  private list: Report[] = [];
  check(text: string) { return checkText(text); }
  report(r: Omit<Report, 'id' | 'at'>): Report {
    const rep: Report = { ...r, id: `rep-${Date.now().toString(36)}`, at: Date.now() };
    this.list.unshift(rep);
    return rep;
  }
  reports() { return this.list; }
}
