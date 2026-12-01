// The game rules. Pure functions: each takes a state and returns a new state
// plus events. No React, no browser APIs, so the server can reuse this file.
import type {
  GameState, GameEvent, Result, NeedKey, SkillKey, Needs, Player, TravelMode, TravelQuote, Thread,
} from './types.ts';
import type { CityPackage, ActionDef, CareerDef, Place, Home } from './city.ts';
import { NYC } from './data/nyc.ts';

export const HOUR = 60;
export const DAY = 24 * HOUR;
export const WEEK = 7 * DAY;
export const RENT_DAY = 4; // Friday (Monday = 0)
export const RENT_HOUR = 9;
export const SUBWAY_FARE = 2.9;
export const MOVING_FEE = 150;
export const TRANSFER_DAILY_CAP = 1000;
export const NEED_KEYS: NeedKey[] = ['hunger', 'energy', 'fun', 'social', 'hygiene', 'bladder'];
export const SKILL_KEYS: SkillKey[] = ['charisma', 'logic', 'creativity', 'fitness', 'hustle'];

const CITIES: Record<string, CityPackage> = { nyc: NYC };
export const getCity = (id = 'nyc'): CityPackage => CITIES[id] ?? NYC;

// Injectable randomness so tests are deterministic.
let rand: () => number = Math.random;
export function setRandom(fn: () => number) { rand = fn; }
const pick = <T,>(xs: T[]): T => xs[Math.floor(rand() * xs.length) % xs.length];

// ---------- clock, weather ----------
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function clock(t: number) {
  const day = Math.floor(t / DAY);
  const week = Math.floor(t / WEEK);
  const dow = day % 7;
  const minuteOfDay = t - day * DAY;
  const hour = Math.floor(minuteOfDay / 60);
  const minute = Math.floor(minuteOfDay % 60);
  // Each game week is a calendar month so seasons turn in a few play sessions.
  const monthIdx = (8 + week) % 12; // starts in September
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const time = `${h12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
  return { day, week, dow, hour, minute, monthIdx, dowName: DOW[dow], month: MONTHS[monthIdx], time, label: `${DOW[dow]} ${time}` };
}

export type Season = 'winter' | 'spring' | 'summer' | 'fall';
export function season(monthIdx: number): Season {
  if (monthIdx === 11 || monthIdx <= 1) return 'winter';
  if (monthIdx <= 4) return 'spring';
  if (monthIdx <= 7) return 'summer';
  return 'fall';
}

export type WeatherKind = 'sunny' | 'cloudy' | 'rain' | 'snow' | 'heat';
function hash(n: number) {
  let x = (n + 0x9e3779b9) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
export function weather(t: number): { kind: WeatherKind; tempF: number; season: Season; icon: string } {
  const c = clock(t);
  const s = season(c.monthIdx);
  const r = hash(c.day * 7 + 3);
  const r2 = hash(c.day * 13 + 11);
  let kind: WeatherKind;
  let tempF: number;
  if (s === 'summer') { kind = r < 0.35 ? 'heat' : r < 0.75 ? 'sunny' : 'rain'; tempF = Math.round(80 + r2 * 18); }
  else if (s === 'winter') { kind = r < 0.25 ? 'snow' : r < 0.6 ? 'cloudy' : r < 0.85 ? 'sunny' : 'rain'; tempF = Math.round(20 + r2 * 20); }
  else { kind = r < 0.45 ? 'sunny' : r < 0.75 ? 'cloudy' : 'rain'; tempF = Math.round(50 + r2 * 22); }
  const icon = { sunny: '☀️', cloudy: '☁️', rain: '🌧️', snow: '❄️', heat: '🥵' }[kind];
  return { kind, tempF, season: s, icon };
}

export function isOpen(place: Place, t: number): boolean {
  if (!place.open) return true;
  const [a, b] = place.open;
  if (a === 0 && b >= 24) return true;
  const h = clock(t).hour + clock(t).minute / 60;
  return b > 24 ? h >= a || h < b - 24 : h >= a && h < b;
}
function inHours(range: [number, number], t: number) {
  return isOpen({ open: range } as Place, t);
}
export const fmtHours = (r?: [number, number]) => {
  if (!r || (r[0] === 0 && r[1] >= 24)) return 'Open 24 hours';
  const f = (h: number) => { const x = h % 24; return `${x % 12 === 0 ? 12 : x % 12}${x < 12 ? 'am' : 'pm'}`; };
  return `${f(r[0])} to ${f(r[1])}`;
};

// ---------- lookups ----------
export const placeById = (s: GameState, id: string) => getCity(s.cityId).places.find(p => p.id === id)!;
export const homeByPlace = (s: GameState, id: string): Home | undefined => getCity(s.cityId).homes.find(h => h.placeId === id);
export const careerById = (s: GameState, id: string): CareerDef => getCity(s.cityId).careers.find(c => c.id === id)!;
const hasTrait = (s: GameState, id: string) => s.player.traits.includes(id as never);

export const priceMult = (s: GameState) => (hasTrait(s, 'frugal') ? 0.9 : 1);
export const money = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const round2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

export function mood(s: GameState): number {
  const w: Needs = { hunger: 1.2, energy: 1.2, fun: 1, social: 0.9, hygiene: 0.8, bladder: 0.9 };
  if (hasTrait(s, 'cleanFreak') && s.needs.hygiene < 30) w.hygiene = 1.6;
  let sum = 0, tw = 0;
  for (const k of NEED_KEYS) { sum += s.needs[k] * w[k]; tw += w[k]; }
  return Math.round(sum / tw);
}
export function moodLabel(m: number) {
  if (m >= 80) return 'Thriving';
  if (m >= 60) return 'Good';
  if (m >= 40) return 'Meh';
  if (m >= 20) return 'Stressed';
  return 'Falling apart';
}

export function payFor(c: CareerDef, level: number) {
  return round2(c.basePay * Math.pow(c.topPay / c.basePay, (level - 1) / 4));
}
export const skillReq = (level: number) => [0, 0, 1.5, 3, 5, 7][level] ?? 99;
export const entryReq = (c: CareerDef) => (c.basePay >= 24 && !c.needsCar ? 1 : 0);
export function shiftsToPromote(s: GameState, level: number) {
  const n = 4 + level * 4;
  return hasTrait(s, 'grinder') ? Math.ceil(n * 0.8) : n;
}

export function earnedNetWorth(s: GameState) {
  return round2(s.bank.cash - s.bank.loan - s.bank.rentOwed - s.bank.purchasedTotal);
}

// ---------- state helpers (mutating a cloned draft) ----------
function ev(events: GameEvent[], tone: GameEvent['tone'], text: string) { events.push({ tone, text }); }

function addTx(s: GameState, amount: number, label: string, kind: 'earned' | 'spent' | 'purchased' | 'transfer') {
  s.bank.cash = round2(s.bank.cash + amount);
  if (kind === 'earned') s.bank.earnedTotal = round2(s.bank.earnedTotal + amount);
  if (kind === 'purchased') s.bank.purchasedTotal = round2(s.bank.purchasedTotal + amount);
  s.bank.txs.push({ t: s.time, amount: round2(amount), label, kind });
  if (s.bank.txs.length > 120) s.bank.txs.splice(0, s.bank.txs.length - 120);
}

export function addMessage(s: GameState, threadId: string, name: string, from: string, text: string, kind: Thread['kind'] = 'npc') {
  let th = s.threads.find(x => x.id === threadId);
  if (!th) { th = { id: threadId, name, kind, messages: [], unread: 0 }; s.threads.unshift(th); }
  th.messages.push({ id: `${s.time}-${th.messages.length}-${Math.floor(rand() * 1e6)}`, from, text, t: s.time });
  if (th.messages.length > 60) th.messages.splice(0, th.messages.length - 60);
  if (from !== 'me') th.unread += 1;
  // most recent thread first
  s.threads = [th, ...s.threads.filter(x => x !== th)];
}

function pushNews(s: GameState, text: string, sponsored = false) {
  s.news.unshift({ t: s.time, text, sponsored });
  if (s.news.length > 40) s.news.length = 40;
}

function finish(s: GameState, events: GameEvent[], ok = true): Result {
  s.log.push(...events);
  if (s.log.length > 40) s.log.splice(0, s.log.length - 40);
  return { state: s, events, ok };
}
const fail = (state: GameState, text: string): Result => ({ state, events: [{ tone: 'bad', text }], ok: false });

function gainSkill(s: GameState, k: SkillKey, amount: number) {
  const city = getCity(s.cityId);
  let m = 1;
  for (const t of s.player.traits) m *= city.traits.find(x => x.id === t)?.skillGain?.[k] ?? 1;
  const dream = city.dreams.find(d => d.id === s.player.dream);
  if (dream?.skill === k) m *= 1.2;
  s.skills[k] = Math.min(10, round2(s.skills[k] + amount * m));
}

// ---------- new game ----------
export interface NewGameInput {
  name: string;
  appearance: Player['appearance'];
  traits: Player['traits'];
  dream: Player['dream'];
  background: Player['background'];
  cityId?: string;
}

export function newGame(input: NewGameInput): GameState {
  const city = getCity(input.cityId);
  const trust = input.background === 'trustFund';
  const homeId = trust ? city.startingHomes.trustFund : city.startingHomes.hustle;
  const s: GameState = {
    version: 1,
    cityId: city.id,
    player: {
      id: `local-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`,
      name: input.name.trim().slice(0, 20) || 'New Yorker',
      appearance: input.appearance,
      traits: input.traits.slice(0, 3),
      dream: input.dream,
      background: input.background,
      createdAt: Date.now(),
    },
    time: 8 * HOUR, // Monday 8 AM
    locationId: homeId,
    pos: { x: city.places.find(p => p.id === homeId)!.x, y: city.places.find(p => p.id === homeId)!.y },
    onStreet: false,
    walkCarry: 0,
    homeId,
    bank: {
      cash: trust ? 12000 : 600,
      purchasedTotal: 0,
      earnedTotal: 0,
      loan: trust ? 0 : 4000,
      loanPayment: trust ? 0 : 40,
      rentOwed: 0,
      missedRent: 0,
      txs: [],
    },
    needs: { hunger: 70, energy: 85, fun: 70, social: 65, hygiene: 80, bladder: 75 },
    skills: trust
      ? { charisma: 1, logic: 1, creativity: 0.5, fitness: 0.5, hustle: 0 }
      : { charisma: 0.5, logic: 0.5, creativity: 0.5, fitness: 0.5, hustle: 1.5 },
    job: null,
    connected: trust,
    ownedOutfits: [input.appearance.outfit],
    sneakers: 0,
    cooldowns: {},
    threads: [],
    muted: [],
    news: [],
    stats: { shifts: 0, partiesThrown: 0, ridesTaken: 0, nightsOut: 0 },
    lastRentWeek: -1,
    log: [],
  };
  s.bank.txs.push({ t: s.time, amount: s.bank.cash, label: trust ? 'Family trust deposit' : 'Everything you saved', kind: 'earned' });
  const home = homeByPlace(s, homeId)!;
  addMessage(s, 'landlord', 'Landlord (Mr. Petrakis)', 'landlord', `Welcome to ${home.name}. Rent is ${money(home.rent)}, due every Friday at 9 AM. Don't make me chase you.`);
  addMessage(s, 'ma', 'Ma', 'ma', trust
    ? 'Your father set up the account. Please call more than once a month. Love you.'
    : 'Proud of you baby. Eat something real, not just chips. Call me Sunday.');
  addMessage(s, 'dre', 'Dre (from back home)', 'dre', trust
    ? 'Heard you got a spot in Williamsburg?? Must be nice lol. Pull up to Kent Ave this weekend.'
    : 'Yo you made it! Rent in the Bronx still cheaper than anywhere. Hit the Jobs app and get that bag.');
  pushNews(s, `${city.headlines[0]}`);
  pushNews(s, `${city.headlines[1]}`);
  pushNews(s, 'Welcome to the city. Check the Jobs app to start earning.');
  for (const t of s.threads) t.unread = 1;
  return s;
}

// ---------- time ----------
function decayMultipliers(s: GameState, hour: number): Needs {
  const city = getCity(s.cityId);
  const m: Needs = { hunger: 1, energy: 1, fun: 1, social: 1, hygiene: 1, bladder: 1 };
  for (const t of s.player.traits) {
    const d = city.traits.find(x => x.id === t)?.decay;
    if (d) for (const k of NEED_KEYS) m[k] *= d[k] ?? 1;
  }
  if (hasTrait(s, 'nightOwl')) m.energy *= hour >= 20 || hour < 4 ? 0.7 : hour >= 6 && hour < 12 ? 1.2 : 1;
  const w = weather(s.time).kind;
  if (w === 'heat') { m.energy *= 1.25; m.hygiene *= 1.3; }
  if (w === 'rain' || w === 'snow') m.fun *= 1.2;
  return m;
}
const BASE_DECAY: Needs = { hunger: 4, energy: 3.5, fun: 3, social: 2.5, hygiene: 2.2, bladder: 6 };

export function passTime(s: GameState, minutes: number, events: GameEvent[], opts: { sleeping?: boolean; comfort?: number } = {}) {
  let left = minutes;
  while (left > 0) {
    const step = Math.min(15, left);
    const beforeDay = clock(s.time).day;
    const hr = step / 60;
    const mult = decayMultipliers(s, clock(s.time).hour);
    for (const k of NEED_KEYS) {
      let rate = BASE_DECAY[k] * mult[k];
      if (opts.sleeping) rate *= k === 'energy' ? 0 : k === 'hygiene' ? 0.5 : 0.4;
      s.needs[k] = clamp(s.needs[k] - rate * hr);
    }
    if (opts.sleeping) s.needs.energy = clamp(s.needs.energy + 12.5 * (opts.comfort ?? 1) * hr);
    s.time += step;
    left -= step;

    if (clock(s.time).day !== beforeDay) newDay(s, events);
    processRent(s, events);

    if (!opts.sleeping) {
      if (s.needs.bladder <= 0) {
        s.needs.bladder = 100;
        s.needs.hygiene = clamp(s.needs.hygiene - 50);
        s.needs.social = clamp(s.needs.social - 15);
        ev(events, 'bad', 'You could not find a bathroom in time. Embarrassing. Hygiene and Social took a hit.');
      }
      if (s.needs.energy <= 0) {
        ev(events, 'bad', 'You passed out from exhaustion and lost 6 hours.');
        if (placeById(s, s.locationId).kind !== 'home' && rand() < 0.4) {
          const lost = Math.min(s.bank.cash, 40);
          if (lost > 0) { addTx(s, -lost, 'Wallet lifted while you were out cold', 'spent'); ev(events, 'bad', `Someone lifted ${money(lost)} from your pocket.`); }
        }
        passTime(s, Math.min(360, left + 360), events, { sleeping: true, comfort: 0.4 });
        left = 0;
      }
    }
  }
}

function newDay(s: GameState, events: GameEvent[]) {
  const city = getCity(s.cityId);
  const w = weather(s.time);
  const c = clock(s.time);
  pushNews(s, pick(city.headlines));
  if (rand() < 0.35) {
    const b = pick(city.billboards);
    pushNews(s, `${b.brand}: ${b.line}`, true);
  }
  const wText = { sunny: 'Clear skies', cloudy: 'Gray and overcast', rain: 'Rain all day, bring an umbrella', snow: 'Snow is coming down, trains are slow', heat: 'Heat wave, stay hydrated' }[w.kind];
  pushNews(s, `Weather: ${wText}. ${w.tempF}°F. (${c.month})`);
  if (c.dow === RENT_DAY - 1) ev(events, 'info', 'Heads up: rent is due tomorrow at 9 AM.');
}

function processRent(s: GameState, events: GameEvent[]) {
  const c = clock(s.time);
  const dueAt = c.week * WEEK + RENT_DAY * DAY + RENT_HOUR * HOUR;
  if (s.time < dueAt || s.lastRentWeek >= c.week) return;
  s.lastRentWeek = c.week;
  const city = getCity(s.cityId);
  const home = homeByPlace(s, s.homeId);

  // Loan payment first.
  if (s.bank.loan > 0) {
    const pay = Math.min(s.bank.loanPayment, s.bank.loan);
    if (s.bank.cash >= pay) {
      addTx(s, -pay, 'Student loan payment', 'spent');
      s.bank.loan = round2(s.bank.loan - pay);
      if (s.bank.loan <= 0) ev(events, 'good', 'Student loan paid off. Free at last.');
    } else {
      s.bank.loan = round2(s.bank.loan * 1.05);
      ev(events, 'bad', 'Missed your loan payment. 5% penalty added to the balance.');
    }
  }

  if (!home || home.rent === 0) return;
  const due = round2(home.rent + s.bank.rentOwed);
  ev(events, 'info', pick(city.slang.rentDue));
  if (s.bank.cash >= due) {
    addTx(s, -due, `Rent: ${home.name}${s.bank.rentOwed ? ' plus back rent' : ''}`, 'spent');
    s.bank.rentOwed = 0;
    s.bank.missedRent = 0;
    ev(events, 'good', `Rent paid: ${money(due)}.`);
    addMessage(s, 'landlord', 'Landlord (Mr. Petrakis)', 'landlord', pick(['Got it. Thanks.', 'Received. See you next Friday.', 'Paid on time. Love to see it.']));
  } else {
    s.bank.missedRent += 1;
    s.bank.rentOwed = round2(s.bank.rentOwed + home.rent * 1.1);
    ev(events, 'bad', `You couldn't cover rent. A 10% late fee was added. You owe ${money(s.bank.rentOwed)}.`);
    const warn = s.bank.missedRent >= 3 ? 'That\'s three weeks. You\'re out.' : s.bank.missedRent === 2 ? 'Two weeks late. One more and I change the locks.' : 'Rent is late. Late fee added. Pay me in the Bank app.';
    addMessage(s, 'landlord', 'Landlord (Mr. Petrakis)', 'landlord', warn);
    if (s.bank.missedRent >= 3) {
      s.bank.loan = round2(s.bank.loan + s.bank.rentOwed);
      s.bank.loanPayment = Math.max(s.bank.loanPayment, 40);
      s.bank.rentOwed = 0;
      s.bank.missedRent = 0;
      s.homeId = city.shelterId;
      ev(events, 'bad', 'Evicted. Your back rent went to collections and you have a bed at the Midtown Shelter. Rebuild.');
      pushNews(s, `Local: another tenant evicted after three missed weeks. "${s.player.name} will bounce back," says a neighbor.`);
    }
  }
}

/** Advance the clock while idle (called by the real-time ticker). */
export function tick(state: GameState, minutes: number): Result {
  const s = structuredClone(state);
  const events: GameEvent[] = [];
  passTime(s, minutes, events);
  return finish(s, events);
}

// ---------- actions at places ----------
export function availableActions(s: GameState): { action: ActionDef; ok: boolean; why?: string; cost: number }[] {
  if (s.onStreet) return [];
  const place = placeById(s, s.locationId);
  const city = getCity(s.cityId);
  const isMine = place.id === s.homeId || place.kind === 'shelter';
  if (place.kind === 'home' && !isMine) return [];
  return city.actions
    .filter(a => a.kinds.includes(place.kind))
    .filter(a => !a.homeOnly || isMine)
    .map(a => {
      const cost = round2(a.cost * priceMult(s));
      let why: string | undefined;
      if (!isOpen(place, s.time) && place.kind !== 'home') why = 'Closed right now';
      else if (a.hours && !inHours(a.hours, s.time)) why = `Only ${fmtHours(a.hours)}`;
      else if (cost > s.bank.cash) why = 'Not enough cash';
      else if (a.tag === 'food' && s.needs.hunger > 95) why = 'You are full';
      else if (a.tag === 'sleep' && a.id === 'sleep' && s.needs.energy > 90) why = 'Not tired';
      return { action: a, ok: !why, why, cost };
    });
}

export function doAction(state: GameState, actionId: string): Result {
  const opt = availableActions(state).find(x => x.action.id === actionId);
  if (!opt) return fail(state, "You can't do that here.");
  if (!opt.ok) return fail(state, opt.why ?? "You can't do that right now.");
  const s = structuredClone(state);
  const events: GameEvent[] = [];
  const a = opt.action;
  if (opt.cost > 0) addTx(s, -opt.cost, a.label.replace(/\s*\(.*\)$/, ''), 'spent');

  if (a.tag === 'sleep') {
    const home = homeByPlace(s, s.homeId);
    const comfort = place(s).kind === 'shelter' ? 0.6 : home?.comfort ?? 1;
    let minutes = a.minutes;
    if (a.id === 'sleep') minutes = Math.round(Math.min(10 * 60, Math.max(60, ((100 - s.needs.energy) / (12.5 * comfort)) * 60)) / 15) * 15;
    passTime(s, minutes, events, { sleeping: true, comfort });
    ev(events, 'good', `Slept ${Math.round(minutes / 60)}h. Energy ${Math.round(s.needs.energy)}.`);
    return finish(s, events);
  }

  passTime(s, a.minutes, events);
  const comfort = homeByPlace(s, s.homeId)?.comfort ?? 1;
  const gains: string[] = [];
  for (const [k, v] of Object.entries(a.effect.needs ?? {}) as [NeedKey, number][]) {
    let amt = v;
    if (v > 0 && k === 'hunger' && hasTrait(s, 'foodie')) amt *= 1.3;
    if (v > 0 && k === 'social' && hasTrait(s, 'socialButterfly')) amt *= 1.5;
    if (v > 0 && k === 'hygiene' && a.id === 'shower' && place(s).id === s.homeId) amt *= comfort;
    s.needs[k] = clamp(s.needs[k] + amt);
    if (v > 0) gains.push(`+${Math.round(amt)} ${cap(k)}`);
  }
  if (a.tag === 'food' && hasTrait(s, 'foodie')) s.needs.fun = clamp(s.needs.fun + 5);
  for (const [k, v] of Object.entries(a.effect.skills ?? {}) as [SkillKey, number][]) {
    gainSkill(s, k, v);
    gains.push(`${cap(k)} up`);
  }
  if (a.tag === 'nightout') s.stats.nightsOut += 1;
  ev(events, 'good', `${a.label.replace(/\s*\(.*\)$/, '')}: ${gains.join(', ') || 'done'}.`);
  return finish(s, events);
}
const place = (s: GameState) => placeById(s, s.locationId);
const cap = (k: string) => k[0].toUpperCase() + k.slice(1);

// ---------- travel ----------
function dist(a: Place, b: Place) { return Math.hypot(a.x - b.x, a.y - b.y); }

export function travelQuotes(s: GameState, destId: string): TravelQuote[] {
  const at = placeById(s, s.locationId);
  const from: Place = s.onStreet ? { ...at, x: s.pos.x, y: s.pos.y, hood: nearestPlace(s).place.hood } : at;
  const to = placeById(s, destId);
  const d = dist(from, to);
  const c = clock(s.time);
  const w = weather(s.time).kind;
  const pm = priceMult(s);
  const ferry = (from.borough === 'staten') !== (to.borough === 'staten');
  const ferryMin = ferry ? 30 : 0;
  if (from.hood === to.hood || d < 30) {
    return [{ mode: 'walk', minutes: Math.max(5, Math.round(d / 2.2)), cost: 0, available: true, note: 'Same neighborhood' }];
  }
  const rush = (c.hour >= 7 && c.hour < 10) || (c.hour >= 16 && c.hour < 19);
  const subwayRunning = !(c.hour >= 1 && c.hour < 5) || true; // 24/7, but slower overnight
  const overnight = c.hour >= 1 && c.hour < 5;
  const taxiMin = Math.round((4 + d / 8) * (rush ? 1.6 : 1) * (w === 'snow' ? 1.4 : 1) + ferryMin);
  const surge = w === 'rain' || w === 'snow' ? 1.5 : rush ? 1.25 : 1;
  const walkMin = Math.round(d / 2.2 + 5) + ferryMin;
  return [
    { mode: 'subway', minutes: Math.round(10 + d / 9 + (overnight ? 15 : 0)) + ferryMin, cost: round2(SUBWAY_FARE * pm), available: subwayRunning, note: ferry ? 'Includes the free ferry' : overnight ? 'Late-night service, longer waits' : 'Usually reliable. Usually.' },
    { mode: 'bus', minutes: Math.round(8 + d / 5) + ferryMin, cost: round2(SUBWAY_FARE * pm), available: true, note: rush ? 'Rush hour traffic' : 'Scenic, slow' },
    { mode: 'taxi', minutes: taxiMin, cost: round2((3 + taxiMin * 1.4) * surge * pm), available: true, note: surge > 1 ? `Surge ${surge}x` : 'Door to door' },
    { mode: 'walk', minutes: walkMin, cost: 0, available: walkMin <= 150, note: walkMin > 150 ? 'Too far to walk' : walkMin > 60 ? 'Long walk, good for Fitness' : 'Free' },
  ];
}

export function travel(state: GameState, destId: string, mode: TravelMode): Result {
  if (destId === state.locationId && !state.onStreet) return fail(state, "You're already here.");
  const q = travelQuotes(state, destId).find(x => x.mode === mode);
  if (!q || !q.available) return fail(state, 'That route is not available.');
  if (q.cost > state.bank.cash) return fail(state, `Not enough cash for the ${mode}. You need ${money(q.cost)}.`);
  if (state.needs.energy < 5 && mode === 'walk') return fail(state, 'Too exhausted to walk that far.');
  const s = structuredClone(state);
  const events: GameEvent[] = [];
  const city = getCity(s.cityId);
  const to = placeById(s, destId);
  if (q.cost > 0) addTx(s, -q.cost, mode === 'taxi' ? 'Taxi ride' : mode === 'bus' ? 'Bus fare' : 'Subway fare', 'spent');
  let minutes = q.minutes;
  if (mode === 'subway' && rand() < 0.15) {
    const delay = 10 + Math.floor(rand() * 16);
    minutes += delay;
    ev(events, 'bad', `${pick(city.slang.delay)} +${delay} min.`);
  } else if (mode === 'subway' && rand() < 0.12) {
    s.needs.fun = clamp(s.needs.fun + 6);
    ev(events, 'info', '"Showtime!" Dancers flipped off the pole. +6 Fun.');
  }
  passTime(s, minutes, events);
  if (mode === 'walk') { gainSkill(s, 'fitness', minutes / 600); s.needs.energy = clamp(s.needs.energy - minutes / 20); }
  s.locationId = destId;
  s.pos = { x: to.x, y: to.y };
  s.onStreet = false;
  s.stats.ridesTaken += mode === 'walk' ? 0 : 1;
  ev(events, 'info', `Arrived at ${to.name} (${to.hood}) after ${minutes} min.`);
  return finish(s, events);
}

// ---------- jobs ----------
export function canApply(s: GameState, c: CareerDef): { ok: boolean; why?: string } {
  if (c.needsCar) return { ok: false, why: 'Needs a car (coming soon)' };
  if (s.job?.careerId === c.id) return { ok: false, why: 'Your current job' };
  const req = entryReq(c);
  if (!s.connected && s.skills[c.skill] < req) return { ok: false, why: `Needs ${cap(c.skill)} ${req}` };
  return { ok: true };
}

export function applyForJob(state: GameState, careerId: string): Result {
  const c = careerById(state, careerId);
  const chk = canApply(state, c);
  if (!chk.ok) return fail(state, chk.why!);
  const s = structuredClone(state);
  const events: GameEvent[] = [];
  const level = s.connected ? 2 : 1;
  if (s.connected) ev(events, 'info', 'Your family made a call. You start one level up.');
  s.connected = false;
  s.job = { careerId, level, shifts: 0, totalShifts: 0 };
  const p = placeById(s, c.placeId);
  ev(events, 'good', `Hired as ${c.titles[level - 1]} in ${c.name} at ${p.name}. ${money(payFor(c, level))} per shift.`);
  addMessage(s, `job-${c.id}`, `${p.name} HR`, 'hr', `Welcome aboard. Shifts run ${fmtHours(c.hours)} at ${p.name}, ${p.hood}. Don't be late.`);
  return finish(s, events);
}

export function quitJob(state: GameState): Result {
  if (!state.job) return fail(state, "You don't have a job.");
  const s = structuredClone(state);
  const c = careerById(s, s.job!.careerId);
  s.job = null;
  return finish(s, [{ tone: 'info', text: `You quit ${c.name}. Freedom, and no paycheck.` }]);
}

export function shiftStatus(s: GameState): { ok: boolean; why?: string } {
  if (!s.job) return { ok: false, why: 'No job yet. Open the Jobs app.' };
  const c = careerById(s, s.job.careerId);
  if (s.onStreet || s.locationId !== c.placeId) return { ok: false, why: `Your shift is at ${placeById(s, c.placeId).name}` };
  if (!inHours(c.hours, s.time)) return { ok: false, why: `Shifts run ${fmtHours(c.hours)}` };
  const crit = NEED_KEYS.find(k => s.needs[k] < 10);
  if (crit) return { ok: false, why: `Your ${crit} is critical. Fix it before you clock in.` };
  return { ok: true };
}

export function workShift(state: GameState): Result {
  const chk = shiftStatus(state);
  if (!chk.ok) return fail(state, chk.why!);
  const s = structuredClone(state);
  const events: GameEvent[] = [];
  const job = s.job!;
  const c = careerById(s, job.careerId);
  const m = mood(s);
  const perf = clamp(m / 75, 0.5, 1.2);
  const traitPay = hasTrait(s, 'grinder') ? 1.15 : 1;
  const pay = round2(payFor(c, job.level) * perf * traitPay);
  passTime(s, 60, events);
  s.needs.energy = clamp(s.needs.energy - 8);
  s.needs.fun = clamp(s.needs.fun - 5);
  s.needs.hygiene = clamp(s.needs.hygiene - 3);
  if (['charisma'].includes(c.skill) || c.tips) s.needs.social = clamp(s.needs.social + 4);
  addTx(s, pay, `${c.titles[job.level - 1]} shift`, 'earned');
  let tipText = '';
  if (c.tips) {
    const tip = round2(pay * rand() * 0.35 * (hasTrait(s, 'charmer') ? 1.5 : 1));
    if (tip > 0.5) { addTx(s, tip, 'Tips', 'earned'); tipText = ` + ${money(tip)} tips`; }
  }
  gainSkill(s, c.skill, 0.12);
  job.shifts += 1; job.totalShifts += 1; s.stats.shifts += 1;
  const perfText = perf < 0.8 ? ' Your mood is dragging your pay down.' : perf > 1.05 ? ' Great energy on shift.' : '';
  ev(events, 'good', `Shift done: ${money(pay)}${tipText}.${perfText}`);

  if (job.level < 5 && job.shifts >= shiftsToPromote(s, job.level)) {
    if (s.skills[c.skill] >= skillReq(job.level + 1)) {
      job.level += 1; job.shifts = 0;
      ev(events, 'good', `Promoted to ${c.titles[job.level - 1]}! Now ${money(payFor(c, job.level))} per shift.`);
      pushNews(s, `Moves: ${s.player.name} promoted to ${c.titles[job.level - 1]} in ${c.name}.`);
    } else if (job.shifts === shiftsToPromote(s, job.level)) {
      ev(events, 'info', `Ready for promotion once ${cap(c.skill)} hits ${skillReq(job.level + 1)}.`);
    }
  }
  return finish(s, events);
}

// ---------- side hustles ----------
export function hustlesHere(s: GameState) {
  if (s.onStreet) return [];
  return getCity(s.cityId).hustles.filter(h => h.placeId === s.locationId);
}

export function doHustle(state: GameState, id: string): Result {
  const h = getCity(state.cityId).hustles.find(x => x.id === id);
  if (!h || state.onStreet || h.placeId !== state.locationId) return fail(state, 'Not here.');
  if ((state.cooldowns[id] ?? 0) > state.time) return fail(state, `Cooling down. Try again after ${clock(state.cooldowns[id]).label}.`);
  if (!isOpen(placeById(state, h.placeId), state.time)) return fail(state, 'Closed right now.');
  const s = structuredClone(state);
  const events: GameEvent[] = [];
  const w = weather(s.time).kind;
  if (id === 'busk') {
    const wf = { sunny: 1.25, cloudy: 1, heat: 0.8, rain: 0.3, snow: 0.2 }[w];
    const earn = round2((5 + s.skills.creativity * 8 + rand() * 20) * wf);
    passTime(s, h.minutes, events);
    addTx(s, earn, 'Busking tips', 'earned');
    s.needs.fun = clamp(s.needs.fun + 10); s.needs.social = clamp(s.needs.social + 6); s.needs.energy = clamp(s.needs.energy - 8);
    gainSkill(s, 'creativity', 0.12); gainSkill(s, 'charisma', 0.06);
    ev(events, 'good', `The crowd tossed you ${money(earn)}.${wf < 0.5 ? ' Weather kept people moving.' : ''}`);
  } else if (id === 'sneakers_buy') {
    const cost = round2(150 * priceMult(s));
    if (s.bank.cash < cost) return fail(state, 'Not enough cash.');
    passTime(s, h.minutes, events);
    addTx(s, -cost, 'Limited sneakers', 'spent');
    s.sneakers += 1;
    ev(events, 'good', `Copped a pair. You hold ${s.sneakers}. Flip them in Washington Square.`);
  } else if (id === 'sneakers_sell') {
    if (s.sneakers < 1) return fail(state, 'You have no sneakers to flip.');
    passTime(s, h.minutes, events);
    const price = round2(110 + rand() * 100 + s.skills.hustle * 8);
    s.sneakers -= 1;
    addTx(s, price, 'Sneaker flip', 'earned');
    gainSkill(s, 'hustle', 0.2);
    ev(events, price >= 150 ? 'good' : 'bad', `Sold a pair for ${money(price)}.${price < 150 ? ' Took an L on that one.' : ''}`);
  } else if (id === 'tutor') {
    if (s.skills.logic < 3) return fail(state, 'You need Logic 3 to tutor.');
    passTime(s, h.minutes, events);
    addTx(s, 45, 'Tutoring', 'earned');
    gainSkill(s, 'logic', 0.05); s.needs.social = clamp(s.needs.social + 5); s.needs.energy = clamp(s.needs.energy - 5);
    ev(events, 'good', 'Tutored a sophomore through calculus. +$45.');
  }
  s.cooldowns[id] = s.time + h.cooldown;
  return finish(s, events);
}

// ---------- housing ----------
export function moveHome(state: GameState, placeId: string): Result {
  const home = homeByPlace(state, placeId);
  if (!home) return fail(state, 'Not a home.');
  if (placeId === state.homeId) return fail(state, 'You already live here.');
  if (state.bank.rentOwed > 0 && home.rent > 0) return fail(state, 'Clear your back rent first. No landlord will take you with arrears.');
  const cost = home.rent > 0 ? round2(home.rent + MOVING_FEE) : 0;
  if (state.bank.cash < cost) return fail(state, `You need ${money(cost)} (first week plus a ${money(MOVING_FEE)} moving van).`);
  const s = structuredClone(state);
  const events: GameEvent[] = [];
  if (cost > 0) addTx(s, -cost, `Move-in: ${home.name}`, 'spent');
  s.homeId = placeId;
  // The first week is prepaid, so skip this week's Friday charge if it has not happened.
  s.lastRentWeek = Math.max(s.lastRentWeek, clock(s.time).week);
  s.bank.missedRent = 0;
  ev(events, 'good', `You moved into ${home.name}. Rent ${money(home.rent)}/week starting next Friday.`);
  if (home.tier >= 4) pushNews(s, `Spotted: ${s.player.name} moving boxes into ${home.name}. Moving on up.`);
  addMessage(s, 'landlord', 'Landlord', 'landlord', home.rent ? `Keys are under the mat at ${placeById(s, placeId).name}. Rent's due Fridays.` : 'Check-in is at the front desk. Curfew is midnight.');
  return finish(s, events);
}

export function payArrears(state: GameState): Result {
  if (state.bank.rentOwed <= 0) return fail(state, 'You owe nothing. Respect.');
  if (state.bank.cash < state.bank.rentOwed) return fail(state, `You need ${money(state.bank.rentOwed)}.`);
  const s = structuredClone(state);
  addTx(s, -s.bank.rentOwed, 'Back rent', 'spent');
  s.bank.rentOwed = 0; s.bank.missedRent = 0;
  addMessage(s, 'landlord', 'Landlord (Mr. Petrakis)', 'landlord', 'Finally. We are square.');
  return finish(s, [{ tone: 'good', text: 'Back rent cleared.' }]);
}

export function payLoan(state: GameState, amount: number): Result {
  const amt = round2(Math.min(amount, state.bank.loan));
  if (amt <= 0) return fail(state, 'No loan to pay.');
  if (state.bank.cash < amt) return fail(state, 'Not enough cash.');
  const s = structuredClone(state);
  addTx(s, -amt, 'Extra loan payment', 'spent');
  s.bank.loan = round2(s.bank.loan - amt);
  return finish(s, [{ tone: 'good', text: s.bank.loan <= 0 ? 'Loan paid off!' : `Paid ${money(amt)} toward your loan.` }]);
}

// ---------- shopping, delivery ----------
export function buyShopItem(state: GameState, itemId: string): Result {
  const item = getCity(state.cityId).shop.find(i => i.id === itemId);
  if (!item) return fail(state, 'Unknown item.');
  if (item.comingSoon) return fail(state, 'Cars are coming soon.');
  if (item.style && state.ownedOutfits.includes(item.style)) {
    const s = structuredClone(state);
    s.player.appearance.outfit = item.style as never;
    return finish(s, [{ tone: 'info', text: `Changed into your ${item.style} fit.` }]);
  }
  const cost = round2(item.price * priceMult(state));
  if (state.bank.cash < cost) return fail(state, `Not enough cash. ${money(cost)} needed.`);
  const s = structuredClone(state);
  addTx(s, -cost, item.name.split(':')[0], 'spent');
  if (item.style) { s.ownedOutfits.push(item.style); s.player.appearance.outfit = item.style as never; }
  s.needs.fun = clamp(s.needs.fun + 12);
  return finish(s, [{ tone: 'good', text: `Bought ${item.name.split(':')[0]}. Looking right. +12 Fun.` }]);
}

export const DELIVERY_FEE = 4.99;
export function orderFood(state: GameState, orderId: string): Result {
  const o = getCity(state.cityId).delivery.find(d => d.id === orderId);
  if (!o) return fail(state, 'Unknown order.');
  const cost = round2(o.price * priceMult(state) + DELIVERY_FEE);
  if (state.bank.cash < cost) return fail(state, pick(getCity(state.cityId).slang.broke));
  if (state.needs.hunger > 95) return fail(state, 'You are full.');
  const s = structuredClone(state);
  const events: GameEvent[] = [];
  addTx(s, -cost, `Delivery: ${o.name}`, 'spent');
  const wait = 25 + Math.floor(rand() * 20) + (weather(s.time).kind === 'rain' ? 15 : 0);
  passTime(s, wait, events);
  s.needs.hunger = clamp(s.needs.hunger + o.hunger * (hasTrait(s, 'foodie') ? 1.3 : 1));
  if (o.fun) s.needs.fun = clamp(s.needs.fun + o.fun);
  ev(events, 'good', `${o.name} arrived after ${wait} min. Tip your rider.`);
  return finish(s, events);
}

// ---------- money in/out (ledger) ----------
export function creditPurchase(state: GameState, amount: number, label: string): Result {
  const s = structuredClone(state);
  addTx(s, amount, label, 'purchased');
  return finish(s, [{ tone: 'good', text: `${money(amount)} City Bucks added (test mode, no real charge).` }]);
}

export function transfersToday(s: GameState) {
  const day = clock(s.time).day;
  return s.bank.txs.filter(t => t.kind === 'transfer' && t.amount < 0 && clock(t.t).day === day).reduce((a, t) => a - t.amount, 0);
}

export function transfer(state: GameState, to: string, amount: number): Result {
  const amt = round2(amount);
  if (!(amt > 0)) return fail(state, 'Enter an amount.');
  if (state.time < 7 * DAY) return fail(state, 'Transfers unlock after your first 7 game days. This blocks fake-account money farming.');
  if (transfersToday(state) + amt > TRANSFER_DAILY_CAP) return fail(state, `Daily transfer cap is ${money(TRANSFER_DAILY_CAP)}.`);
  if (state.bank.cash < amt) return fail(state, 'Not enough cash.');
  const s = structuredClone(state);
  addTx(s, -amt, `Sent to ${to}`, 'transfer');
  return finish(s, [{ tone: 'info', text: `Sent ${money(amt)} to ${to}. Logged for safety review.` }]);
}

// ---------- dreams ----------
export function dreamProgress(s: GameState): { pct: number; text: string } {
  const d = getCity(s.cityId).dreams.find(x => x.id === s.player.dream)!;
  const careerFor: Partial<Record<string, string>> = { wallStreet: 'finance', broadway: 'broadway', techFounder: 'tech', landlord: 'realestate', influencer: 'creator' };
  const cid = careerFor[d.id];
  if (cid) {
    const lvl = s.job?.careerId === cid ? s.job.level : 0;
    return { pct: Math.round((lvl / 5) * 100), text: lvl ? `Level ${lvl} of 5` : `Get a ${careerById(s, cid).name} job to start` };
  }
  const manhattan = placeById(s, s.homeId).borough === 'manhattan' && s.homeId !== getCity(s.cityId).shelterId;
  const cashPct = Math.min(1, Math.max(0, s.bank.cash / 50000));
  return { pct: Math.round(((manhattan ? 0.3 : 0) + cashPct * 0.7) * 100), text: `${manhattan ? 'Manhattan address ✓' : 'Need a Manhattan address'} · ${money(Math.round(s.bank.cash))} of $50,000` };
}

// ---------- free walking on the map ----------
export const WALK_UNITS_PER_GAME_MIN = 2.2; // same pace as the walk quote
export const ENTER_RADIUS = 9;

function pointInPoly(x: number, y: number, pts: [number, number][]) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function distToSeg(x: number, y: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy));
}
const polyCache = new Map<string, [number, number][]>();
function polyOf(points: string) {
  let p = polyCache.get(points);
  if (!p) { p = points.split(' ').map(xy => xy.split(',').map(Number) as [number, number]); polyCache.set(points, p); }
  return p;
}

/** Land or a bridge. Water is not walkable. */
export function isWalkable(cityId: string, x: number, y: number) {
  const city = getCity(cityId);
  if (city.boroughs.some(b => pointInPoly(x, y, polyOf(b.points)))) return true;
  return (city.bridges ?? []).some(br => distToSeg(x, y, br.a, br.b) <= br.width / 2);
}

export function nearestPlace(s: GameState, x = s.pos.x, y = s.pos.y) {
  let best = getCity(s.cityId).places[0], bd = Infinity;
  for (const p of getCity(s.cityId).places) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
  return { place: best, dist: bd };
}

/**
 * Move the player to (x, y) along a straight line the UI already checked for
 * water. Walking spends game time at walking pace, burns a bit of Energy, and
 * builds Fitness. Reaching a place walks you in.
 */
export function walkTo(state: GameState, x: number, y: number): Result {
  const d = Math.hypot(x - state.pos.x, y - state.pos.y);
  if (d < 0.01) return { state, events: [], ok: true };
  if (!isWalkable(state.cityId, x, y)) return fail(state, "That's water. Take a bridge, the subway or the ferry.");
  if (state.needs.energy < 3) return fail(state, 'Too exhausted to walk. Take the subway or a taxi.');
  const s = structuredClone(state);
  const events: GameEvent[] = [];
  s.pos = { x, y };
  s.walkCarry += d / WALK_UNITS_PER_GAME_MIN;
  const whole = Math.floor(s.walkCarry);
  if (whole >= 1) {
    s.walkCarry -= whole;
    passTime(s, whole, events);
    s.needs.energy = clamp(s.needs.energy - whole / 20);
    gainSkill(s, 'fitness', whole / 600);
  }
  const near = nearestPlace(s);
  if (near.dist <= ENTER_RADIUS) {
    if (s.onStreet || s.locationId !== near.place.id) {
      s.onStreet = false;
      s.locationId = near.place.id;
      ev(events, 'info', `You walked into ${near.place.name}.`);
    }
  } else {
    s.onStreet = true;
  }
  return finish(s, events);
}

/** Older saves have no map position. */
export function migrate(state: GameState): GameState {
  if (state.pos && typeof state.onStreet === 'boolean') return state;
  const p = placeById(state, state.locationId);
  return { ...state, pos: { x: p.x, y: p.y }, onStreet: false, walkCarry: 0 };
}
