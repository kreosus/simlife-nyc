import type { MultiplayerService, PresencePlayer, RoomMessage } from './types.ts';
import type { Appearance, BodyType, OutfitStyle } from '../game/types.ts';
import { getCity, clock, DAY } from '../game/engine.ts';
import { checkText } from './moderation.ts';

// A simulated city so v0.1 feels alive offline. Every simulated player follows
// a daily schedule (home, work, hangout) derived from a seed, so positions are
// stable for a given game time. The online version replaces this class with a
// realtime client; screens only see the MultiplayerService interface.

const FIRST = ['Maya', 'Jaylen', 'Priya', 'Luis', 'Keisha', 'Tomás', 'Aaliyah', 'Dmitri', 'Sofia', 'Malik', 'Mei', 'Andre', 'Fatima', 'Connor', 'Yara', 'Kwame', 'Rosa', 'Ethan', 'Nia', 'Hiro', 'Zoe', 'Omar', 'Brianna', 'Sam', 'Imani', 'Diego', 'Leah', 'Tariq', 'Gabi', 'Jun', 'Destiny', 'Marco', 'Ama', 'Kai', 'Renee', 'Vikram', 'Chanel', 'Ezra', 'Lola', 'Rashad'];
const HANDLE = ['BX', 'BK', 'QNS', 'NYC', 'Uptown', 'Downtown', 'LES', 'Flatbush', 'Astoria', 'Harlem'];
const STATUS = {
  home: ['chilling at home', 'sleeping', 'cooking', 'binge-watching'],
  work: ['on shift', 'grinding', 'in a meeting', 'clocked in'],
  fun: ['vibing', 'out with the crew', 'people-watching', 'getting food'],
};
const LINES: Record<string, string[]> = {
  bar: ['Who got next round?', 'This DJ is actually good tonight', 'Happy hour ends in 10, move fast', 'Anybody from Queens in here?'],
  club: ['The bass is crazy', 'Line was 40 min but worth it', "We're not leaving till they turn the lights on", 'Who knows the DJ?'],
  rooftop: ['That view never gets old', '$24 for this spritz is crazy', 'Sunset in 5'],
  park: ['Anyone wanna play chess?', 'Beautiful day out', 'This guy on the sax is killing it', 'My dog just stole a hot dog'],
  bodega: ['Papi, chopped cheese with everything', 'Who fed the cat?', 'Lotto is up to 200 mil'],
  pizza: ['Fold it, never fork it', 'Best slice in the city, no debate', 'Pass the red pepper'],
  diner: ['Coffee refill please', 'Pancakes hit different at 2 AM', 'This menu is a novel'],
  truck: ['Extra white sauce, always', 'Line is long but it moves', 'Hot sauce is no joke'],
  beach: ['Water is freezing lol', 'Coaster or the beach first?', 'Sun is out, finally'],
  office: ['Rent due Friday, grinding', 'Who took my oat milk', 'Meeting could have been an email'],
  default: ['Rent is crazy this month', 'Train was delayed AGAIN', "What's good?", 'Anybody hiring?', 'This city never sleeps'],
};

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

interface Bot { id: string; name: string; appearance: Appearance; home: string; work: string; hangouts: string[]; nightOwl: boolean; base: number; title: string }

export class LocalSimCity implements MultiplayerService {
  readonly mode = 'local-sim' as const;
  private bots: Bot[];
  private logs = new Map<string, RoomMessage[]>();
  private lastPulse = new Map<string, number>();

  constructor(cityId = 'nyc', count = 40) {
    const city = getCity(cityId);
    const homes = city.homes.filter(h => h.rent > 0);
    const hangKinds = ['bar', 'club', 'rooftop', 'park', 'pizza', 'diner', 'truck', 'beach', 'bodega', 'museum', 'gym', 'fine'];
    const hangs = city.places.filter(p => hangKinds.includes(p.kind));
    const careers = city.careers.filter(c => !c.needsCar);
    const bodies: BodyType[] = ['slim', 'average', 'athletic', 'curvy'];
    const outfits: OutfitStyle[] = ['streetwear', 'business', 'casual', 'club'];
    this.bots = Array.from({ length: count }, (_, i) => {
      const r = rng(i * 977 + 13);
      const home = homes[Math.floor(Math.pow(r(), 1.6) * homes.length)];
      const career = careers[Math.floor(r() * careers.length)];
      const level = 1 + Math.floor(Math.pow(r(), 1.8) * 5);
      const base = Math.round(Math.pow(r(), 3) * 400000 + home.rent * 20 + 500);
      return {
        id: `sim-${i}`,
        name: `${FIRST[i % FIRST.length]}${r() < 0.5 ? '_' + HANDLE[Math.floor(r() * HANDLE.length)] : ''}`,
        appearance: { body: bodies[Math.floor(r() * 4)], skin: Math.floor(r() * 8), hair: Math.floor(r() * 10), hairColor: Math.floor(r() * 6), outfit: outfits[Math.floor(r() * 4)] },
        home: home.placeId,
        work: career.placeId,
        hangouts: [0, 1, 2].map(() => hangs[Math.floor(r() * hangs.length)].id),
        nightOwl: r() < 0.35,
        base,
        title: `${career.titles[level - 1]}, ${career.name}`,
      };
    });
  }

  private where(b: Bot, t: number): { placeId: string; status: string } {
    const c = clock(t);
    const r = rng(c.day * 31 + Number(b.id.slice(4)) * 7);
    const off = Math.floor(r() * 3) - 1;
    const h = (c.hour + 24 - off) % 24;
    const weekend = c.dow >= 5;
    const pickS = (xs: string[]) => xs[Math.floor(r() * xs.length)];
    if (b.nightOwl) {
      if (h >= 22 || h < 3) return { placeId: b.hangouts[c.day % 3], status: pickS(STATUS.fun) };
      if (h < 12) return { placeId: b.home, status: 'sleeping' };
      if (!weekend && h < 20) return { placeId: b.work, status: pickS(STATUS.work) };
      return { placeId: b.hangouts[(c.day + 1) % 3], status: pickS(STATUS.fun) };
    }
    if (h < 7 || h >= 23) return { placeId: b.home, status: h < 7 ? 'sleeping' : pickS(STATUS.home) };
    if (!weekend && h >= 9 && h < 17) return { placeId: b.work, status: pickS(STATUS.work) };
    return { placeId: b.hangouts[(c.day + h) % 3], status: pickS(STATUS.fun) };
  }

  players(t: number): PresencePlayer[] {
    const day = Math.floor(t / DAY);
    return this.bots.map(b => {
      const w = this.where(b, t);
      return { id: b.id, name: b.name, appearance: b.appearance, placeId: w.placeId, status: w.status, netWorth: Math.round(b.base * (1 + day * 0.015)), title: b.title };
    });
  }

  playersAt(placeId: string, t: number) { return this.players(t).filter(p => p.placeId === placeId); }

  roomLog(placeId: string) { return this.logs.get(placeId) ?? []; }

  private push(placeId: string, m: RoomMessage) {
    const l = this.logs.get(placeId) ?? [];
    l.push(m);
    if (l.length > 40) l.splice(0, l.length - 40);
    this.logs.set(placeId, l);
    return m;
  }

  sendChat(placeId: string, me: { id: string; name: string }, text: string) {
    const res = checkText(text);
    if (!res.ok) return { ok: false, reason: res.reason };
    const m = this.push(placeId, { id: `m-${Date.now()}-${Math.random()}`, fromId: me.id, fromName: me.name, text: res.clean, at: Date.now() });
    return { ok: true, message: m };
  }

  sendEmote(placeId: string, me: { id: string; name: string }, emote: string, targetName?: string) {
    return this.push(placeId, { id: `e-${Date.now()}-${Math.random()}`, fromId: me.id, fromName: me.name, text: targetName ? `${emote} ${targetName}` : emote, at: Date.now(), emote: true });
  }

  pulse(placeId: string, t: number): RoomMessage[] {
    const here = this.playersAt(placeId, t).filter(p => p.status !== 'sleeping');
    if (!here.length) return [];
    const last = this.lastPulse.get(placeId) ?? -Infinity;
    if (t - last < 20) return [];
    this.lastPulse.set(placeId, t);
    if (Math.random() > 0.45) return [];
    const kind = getCity().places.find(p => p.id === placeId)?.kind ?? 'default';
    const lines = LINES[kind] ?? LINES.default;
    const who = here[Math.floor(Math.random() * here.length)];
    const text = Math.random() < 0.3 ? LINES.default[Math.floor(Math.random() * LINES.default.length)] : lines[Math.floor(Math.random() * lines.length)];
    return [this.push(placeId, { id: `p-${t}-${who.id}`, fromId: who.id, fromName: who.name, text, at: Date.now() })];
  }
}
