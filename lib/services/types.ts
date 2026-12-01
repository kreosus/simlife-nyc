// Service interfaces. v0.1 ships local stand-ins; v0.2+ swaps in server-backed
// implementations behind these same shapes without touching the screens.
import type { Appearance } from '../game/types.ts';

export interface Account {
  id: string;
  displayName: string;
  provider: 'guest' | 'email' | 'google' | 'apple';
  ageConfirmed: boolean; // 18+ declaration at sign-up
  createdAt: number;
  email?: string;
}

export interface AuthService {
  current(): Account | null;
  signInAsGuest(displayName: string, ageConfirmed: boolean): Account;
  signOut(): void;
}

export interface PresencePlayer {
  id: string;
  name: string;
  appearance: Appearance;
  placeId: string;
  status: string;      // short "what they're doing"
  netWorth: number;    // earned net worth, for the leaderboard
  title: string;
}

export interface RoomMessage { id: string; fromId: string; fromName: string; text: string; at: number; emote?: boolean }

export interface MultiplayerService {
  readonly mode: 'local-sim' | 'online';
  /** Everyone in the city at this game time. */
  players(gameTime: number): PresencePlayer[];
  playersAt(placeId: string, gameTime: number): PresencePlayer[];
  /** Chat in the room for a place (venue chat). Messages pass moderation first. */
  sendChat(placeId: string, me: { id: string; name: string }, text: string): { ok: boolean; reason?: string; message?: RoomMessage };
  sendEmote(placeId: string, me: { id: string; name: string }, emote: string, targetName?: string): RoomMessage;
  roomLog(placeId: string): RoomMessage[];
  /** Ambient activity, returns any new messages for the room. */
  pulse(placeId: string, gameTime: number): RoomMessage[];
}

export interface CurrencyPack { id: string; name: string; bucks: number; priceUsd: number; badge?: string }
export interface PurchaseResult { ok: boolean; bucks: number; receiptId: string; testMode: boolean; error?: string }

export interface PaymentService {
  readonly testMode: boolean;
  packs(): CurrencyPack[];
  purchase(packId: string, accountId: string): Promise<PurchaseResult>;
}

export interface ModerationResult { ok: boolean; clean: string; reason?: string }
export interface Report { id: string; targetId: string; targetName: string; reason: string; context: string; at: number }

export interface ModerationService {
  check(text: string): ModerationResult;
  report(r: Omit<Report, 'id' | 'at'>): Report;
  reports(): Report[];
}
