// One place to choose implementations. Swap these when the servers exist.
import { LocalAuth } from './auth.ts';
import { LocalSimCity } from './multiplayer.ts';
import { MockPayments } from './payments.ts';
import { LocalModeration } from './moderation.ts';
import type { AuthService, MultiplayerService, PaymentService, ModerationService } from './types.ts';

let cache: { auth: AuthService; multiplayer: MultiplayerService; payments: PaymentService; moderation: ModerationService } | null = null;

export function services() {
  if (!cache) {
    cache = {
      auth: new LocalAuth(),
      multiplayer: new LocalSimCity('nyc'),
      payments: new MockPayments(),
      moderation: new LocalModeration(),
    };
  }
  return cache;
}
export type * from './types.ts';
