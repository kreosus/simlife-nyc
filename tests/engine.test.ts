import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newGame, tick, doAction, travel, applyForJob, workShift, moveHome, creditPurchase, earnedNetWorth,
  setRandom, DAY, HOUR, clock, transfer, payFor, careerById,
} from '../lib/game/engine.ts';
import { checkText } from '../lib/services/moderation.ts';
import type { GameState } from '../lib/game/types.ts';

setRandom(() => 0.5);
const base = (bg: 'hustle' | 'trustFund' = 'hustle') => newGame({
  name: 'Test', appearance: { body: 'average', skin: 0, hair: 0, hairColor: 0, outfit: 'casual' },
  traits: ['frugal', 'gymRat'], dream: 'makeIt', background: bg,
});
const keepAlive = (s: GameState) => { for (const k of Object.keys(s.needs) as (keyof GameState['needs'])[]) s.needs[k] = 100; return s; };

test('backgrounds start differently', () => {
  const h = base('hustle'); const t = base('trustFund');
  assert.equal(h.bank.cash, 600); assert.equal(h.bank.loan, 4000); assert.equal(h.homeId, 'home_fordham');
  assert.equal(t.bank.cash, 12000); assert.equal(t.homeId, 'home_williamsburg'); assert.ok(t.connected);
});

test('needs decay over time', () => {
  const s = base();
  const r = tick(s, 2 * HOUR);
  assert.ok(r.state.needs.hunger < s.needs.hunger);
  assert.equal(r.state.time, s.time + 120);
});

test('rent and loan charged Friday 9 AM', () => {
  let s = base();
  // jump to Friday 8:45 AM, keeping needs full so no accidents
  s.time = 4 * DAY + 8 * HOUR + 45; keepAlive(s);
  s = tick(s, 30).state;
  assert.equal(s.bank.cash, 600 - 40 - 180);
  assert.equal(s.lastRentWeek, 0);
});

test('missed rent adds late fee, three misses evicts', () => {
  let s = base(); s.bank.cash = 0;
  for (let w = 0; w < 3; w++) { s.time = w * 7 * DAY + 4 * DAY + 8 * HOUR + 45; keepAlive(s); s = tick(s, 30).state; }
  assert.equal(s.homeId, 'shelter');
  assert.equal(s.bank.rentOwed, 0);
  assert.ok(s.bank.loan > 4000);
});

test('job: hire, shift pays, promotion after enough shifts', () => {
  let s = base();
  s = applyForJob(s, 'barista').state;
  assert.equal(s.job?.level, 1);
  s.locationId = 'court_sq_coffee'; s.time = 2 * DAY + 9 * HOUR;
  s.skills.charisma = 2;
  const before = s.bank.cash;
  for (let i = 0; i < 8; i++) { keepAlive(s); const r = workShift(s); assert.ok(r.ok, r.events[0]?.text); s = r.state; }
  assert.ok(s.bank.cash > before);
  assert.equal(s.job?.level, 2);
});

test('shift blocked away from workplace', () => {
  let s = applyForJob(base(), 'barista').state;
  assert.equal(workShift(s).ok, false);
});

test('trust fund connection starts at level 2', () => {
  const s = applyForJob(base('trustFund'), 'finance').state;
  assert.equal(s.job?.level, 2);
  assert.equal(payFor(careerById(s, 'finance'), 5), 420);
});

test('subway costs a fare and moves you', () => {
  const s = base();
  const r = travel(s, 'stmarks_slice', 'subway');
  assert.ok(r.ok);
  assert.equal(r.state.locationId, 'stmarks_slice');
  assert.ok(r.state.bank.cash < s.bank.cash);
});

test('actions need the right place and cash', () => {
  let s = base();
  assert.equal(doAction(s, 'slice').ok, false);
  s.locationId = 'stmarks_slice'; s.time = 12 * HOUR; s.needs.hunger = 30;
  const r = doAction(s, 'slice');
  assert.ok(r.ok);
  assert.ok(r.state.needs.hunger > 30);
});

test('moving prepays the first week', () => {
  let s = base(); s.bank.cash = 2000;
  s = moveHome(s, 'home_bushwick').state;
  assert.equal(s.homeId, 'home_bushwick');
  assert.equal(s.bank.cash, 2000 - 380 - 150);
});

test('purchased bucks never raise earned net worth', () => {
  const s = base();
  const r = creditPurchase(s, 3000, 'pack');
  assert.equal(earnedNetWorth(r.state), earnedNetWorth(s));
  assert.equal(r.state.bank.cash, s.bank.cash + 3000);
});

test('transfers locked for new accounts and capped', () => {
  let s = base(); s.bank.cash = 5000;
  assert.equal(transfer(s, 'Maya', 100).ok, false);
  s.time = 8 * DAY;
  assert.equal(transfer(s, 'Maya', 1500).ok, false);
  assert.ok(transfer(s, 'Maya', 500).ok);
});

test('chat filter blocks real-money trading and personal info', () => {
  assert.equal(checkText('selling bucks on venmo').ok, false);
  assert.equal(checkText('call me 212-555-0101').ok, false);
  assert.equal(checkText('what a day').ok, true);
  assert.equal(checkText('this shit is good').clean, 'this **** is good');
});

test('clock labels', () => {
  assert.equal(clock(8 * HOUR).label, 'Mon 8:00 AM');
  assert.equal(clock(4 * DAY + 21 * HOUR + 30).label, 'Fri 9:30 PM');
});

import { walkTo, isWalkable, migrate } from '../lib/game/engine.ts';

test('walking moves you, spends time, and enters places', () => {
  let s = base();
  s.locationId = 'stmarks_slice'; s.pos = { x: 284, y: 466 };
  const t0 = s.time;
  s = walkTo(s, 284, 445).state; // halfway-ish toward EV apartment, off any place
  assert.equal(s.onStreet, true);
  s = walkTo(s, 297, 452).state; // EV one-bedroom
  assert.equal(s.onStreet, false);
  assert.equal(s.locationId, 'home_eastvillage');
  assert.ok(s.time > t0);
});

test('water blocks walking, bridges do not', () => {
  assert.equal(isWalkable('nyc', 300, 510), false); // East River
  assert.equal(isWalkable('nyc', 300, 532), true);  // on the Brooklyn Bridge
  const r = walkTo(base(), 100, 100);
  assert.equal(r.ok, false);
});

test('actions are off while on the street', () => {
  let s = base();
  s = walkTo(s, s.pos.x + 15, s.pos.y + 3).state;
  assert.equal(s.onStreet, true);
  assert.equal(doAction(s, 'shower').ok, false);
});

test('old saves get a map position', () => {
  const s = base() as Partial<GameState>;
  delete s.pos; delete (s as { onStreet?: boolean }).onStreet;
  const m = migrate(s as GameState);
  assert.equal(m.pos.x, 452);
});
