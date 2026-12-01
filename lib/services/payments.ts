import type { CurrencyPack, PaymentService, PurchaseResult } from './types.ts';

export const PACKS: CurrencyPack[] = [
  { id: 'pack_starter', name: 'MetroCard Money', bucks: 500, priceUsd: 0.99 },
  { id: 'pack_hustle', name: 'Side Hustle Stack', bucks: 3000, priceUsd: 4.99, badge: 'Popular' },
  { id: 'pack_boss', name: 'Corner Office Bag', bucks: 15000, priceUsd: 19.99, badge: 'Best value' },
];

/**
 * Test-mode payments: no provider, no charge. The real version calls a server
 * route that creates a checkout session, and only a verified provider webhook
 * credits the ledger. The client never credits currency on its own.
 */
export class MockPayments implements PaymentService {
  readonly testMode = true;
  packs() { return PACKS; }
  async purchase(packId: string, _accountId: string): Promise<PurchaseResult> {
    const p = PACKS.find(x => x.id === packId);
    await new Promise(r => setTimeout(r, 500));
    if (!p) return { ok: false, bucks: 0, receiptId: '', testMode: true, error: 'Unknown pack' };
    return { ok: true, bucks: p.bucks, receiptId: `test_${Date.now().toString(36)}`, testMode: true };
  }
}
