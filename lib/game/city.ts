// A city is a data package. New York is the first; adding LA or Chicago means
// writing another package with the same shape, not changing the engine.
import type { NeedKey, SkillKey, TraitId, DreamId } from './types.ts';

export type PlaceKind =
  | 'home' | 'bodega' | 'pizza' | 'diner' | 'truck' | 'fine' | 'bar' | 'club' | 'rooftop'
  | 'park' | 'beach' | 'gym' | 'museum' | 'university' | 'office' | 'hospital' | 'theater'
  | 'store' | 'ferry' | 'shelter' | 'studio' | 'site' | 'cafe' | 'school' | 'hub';

export interface Borough { id: string; name: string; points: string; labelX: number; labelY: number }

export interface Place {
  id: string;
  name: string;
  kind: PlaceKind;
  hood: string;      // neighborhood name
  borough: string;
  x: number; y: number;
  blurb: string;
  open?: [number, number]; // hours, end may be > 24 for after midnight
}

export interface Home {
  placeId: string;
  name: string;
  rent: number;      // weekly
  comfort: number;   // energy & hygiene refill multiplier
  tier: number;
}

export interface Effect {
  needs?: Partial<Record<NeedKey, number>>;
  skills?: Partial<Record<SkillKey, number>>;
}

export interface ActionDef {
  id: string;
  label: string;
  kinds: PlaceKind[];
  minutes: number;
  cost: number;
  effect: Effect;
  homeOnly?: boolean;  // only at your own home (or shelter)
  hours?: [number, number];
  tag?: 'sleep' | 'nightout' | 'food' | 'social';
  requires?: { skill: SkillKey; min: number };
}

export interface CareerDef {
  id: string;
  name: string;
  sector: string;
  placeId: string;
  skill: SkillKey;
  hours: [number, number];
  basePay: number;
  topPay: number;
  tips?: boolean;
  needsCar?: boolean;
  titles: [string, string, string, string, string];
  dream?: DreamId;
}

export interface HustleDef {
  id: string;
  label: string;
  placeId: string;
  minutes: number;
  cooldown: number; // minutes
  blurb: string;
}

export interface TraitDef {
  id: TraitId;
  name: string;
  blurb: string;
  decay?: Partial<Record<NeedKey, number>>; // multiplier on decay
  skillGain?: Partial<Record<SkillKey, number>>;
  priceMult?: number;
  payMult?: number;
}

export interface DreamDef { id: DreamId; name: string; blurb: string; skill: SkillKey; goal: string }

export interface SubwayLine { id: string; color: string; name: string; points: [number, number][] }

export interface Bridge { id: string; name: string; a: [number, number]; b: [number, number]; width: number }

export interface Billboard { id: string; brand: string; line: string; x: number; y: number; color: string }

export interface ShopItem { id: string; name: string; price: number; kind: 'outfit' | 'car'; style?: string; comingSoon?: boolean }

export interface FoodOrder { id: string; name: string; price: number; hunger: number; fun?: number }

export interface CityPackage {
  id: string;
  name: string;
  currency: string;
  viewBox: string;
  boroughs: Borough[];
  places: Place[];
  homes: Home[];
  actions: ActionDef[];
  careers: CareerDef[];
  hustles: HustleDef[];
  traits: TraitDef[];
  dreams: DreamDef[];
  subway: SubwayLine[];
  bridges?: Bridge[];
  billboards: Billboard[];
  shop: ShopItem[];
  delivery: FoodOrder[];
  slang: { rentDue: string[]; delay: string[]; win: string[]; broke: string[] };
  headlines: string[];
  startingHomes: { trustFund: string; hustle: string };
  shelterId: string;
}
