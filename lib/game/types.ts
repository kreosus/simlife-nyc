// Core game types. Everything here is plain data so the same rules can run
// in the browser today and on the authoritative server later.

export type NeedKey = 'hunger' | 'energy' | 'fun' | 'social' | 'hygiene' | 'bladder';
export type SkillKey = 'charisma' | 'logic' | 'creativity' | 'fitness' | 'hustle';
export type Needs = Record<NeedKey, number>;
export type Skills = Record<SkillKey, number>;

export type BodyType = 'slim' | 'average' | 'athletic' | 'curvy';
export type OutfitStyle = 'streetwear' | 'business' | 'casual' | 'club';
export type Background = 'trustFund' | 'hustle';
export type TraitId =
  | 'nightOwl' | 'grinder' | 'socialButterfly' | 'foodie'
  | 'cleanFreak' | 'frugal' | 'charmer' | 'gymRat';
export type DreamId = 'wallStreet' | 'broadway' | 'techFounder' | 'landlord' | 'influencer' | 'makeIt';

export interface Appearance {
  body: BodyType;
  skin: number;    // index into skin tone palette
  hair: number;    // index into hairstyles
  hairColor: number;
  outfit: OutfitStyle;
}

export interface Player {
  id: string;
  name: string;
  appearance: Appearance;
  traits: TraitId[];
  dream: DreamId;
  background: Background;
  createdAt: number; // real ms timestamp
}

export interface Tx {
  t: number;       // game minute
  amount: number;  // + in, - out
  label: string;
  kind: 'earned' | 'spent' | 'purchased' | 'transfer';
}

export interface Bank {
  cash: number;
  purchasedTotal: number; // real-money top-ups (never count for leaderboards)
  earnedTotal: number;
  loan: number;           // student loan / micro-debt balance
  loanPayment: number;    // weekly
  rentOwed: number;       // arrears including late fees
  missedRent: number;     // consecutive missed rent days
  txs: Tx[];
}

export interface JobState {
  careerId: string;
  level: number; // 1..5
  shifts: number; // shifts at current level
  totalShifts: number;
}

export interface ChatMessage {
  id: string;
  from: string; // 'me' or a contact id
  text: string;
  t: number;
  flagged?: boolean;
}

export interface Thread {
  id: string;        // contact id
  name: string;
  kind: 'npc' | 'player' | 'system';
  messages: ChatMessage[];
  unread: number;
}

export interface GameEvent {
  tone: 'info' | 'good' | 'bad';
  text: string;
}

export interface GameState {
  version: 1;
  cityId: string;
  player: Player;
  time: number;          // game minutes since Monday 00:00 of week 0
  locationId: string;   // last place you were at (or are at, when not on the street)
  pos: { x: number; y: number }; // map position, for free walking
  onStreet: boolean;    // true while walking between places
  walkCarry: number;    // fractional game minutes walked, not yet applied
  homeId: string;
  bank: Bank;
  needs: Needs;
  skills: Skills;
  job: JobState | null;
  connected: boolean;    // Trust Fund perk: first hire starts at level 2
  ownedOutfits: string[];
  sneakers: number;      // side hustle inventory
  cooldowns: Record<string, number>; // id -> game minute when available
  threads: Thread[];
  muted: string[];
  news: { t: number; text: string; sponsored?: boolean }[];
  stats: { shifts: number; partiesThrown: number; ridesTaken: number; nightsOut: number };
  lastRentWeek: number;  // week index of the last rent charge processed
  log: GameEvent[];      // recent events (newest last)
}

export type TravelMode = 'walk' | 'subway' | 'bus' | 'taxi';

export interface TravelQuote {
  mode: TravelMode;
  minutes: number;
  cost: number;
  note?: string;
  available: boolean;
}

export interface Result {
  state: GameState;
  events: GameEvent[];
  ok: boolean;
}
