/**
 * Stock is always counted in PIECES. Cartons/packs are only a way of entering and showing it.
 */
import { floorToStep, naira, roundKobo, sum, type Kobo } from './money.ts';

/* ---------- Cartons and pieces ---------- */

/** 2 cartons of 40 + 5 loose = 85 pieces. */
export function toPieces(packs: number, piecesPerPack: number, loose = 0): number {
  assertWhole(packs, 'packs');
  assertWhole(loose, 'loose pieces');
  assertPositiveWhole(piecesPerPack, 'pieces per pack');
  return packs * piecesPerPack + loose;
}

/** 32 pieces in cartons of 40 → { packs: 0, loose: 32 }; 85 → { packs: 2, loose: 5 }. */
export function splitPieces(pieces: number, piecesPerPack: number): { packs: number; loose: number } {
  assertWhole(pieces, 'pieces');
  assertPositiveWhole(piecesPerPack, 'pieces per pack');
  const sign = pieces < 0 ? -1 : 1;
  const abs = Math.abs(pieces);
  // `|| 0` turns JavaScript's -0 into a plain 0.
  return { packs: sign * Math.floor(abs / piecesPerPack) || 0, loose: sign * (abs % piecesPerPack) || 0 };
}

/** "0 cartons + 32", "2 cartons + 5", "1 carton". The word is the pack name: carton, pack, crate… */
export function describePieces(pieces: number, piecesPerPack: number, packWord = 'carton'): string {
  const { packs, loose } = splitPieces(pieces, piecesPerPack);
  const packText = `${packs} ${packs === 1 ? packWord : `${packWord}s`}`;
  return loose === 0 && packs !== 0 ? packText : `${packText} + ${loose}`;
}

/* ---------- Buying price ---------- */

/** Carton cost → cost per piece: ₦11,200 for 40 → ₦280. */
export function costPerPiece(packCost: Kobo, piecesPerPack: number): Kobo {
  assertPositiveWhole(piecesPerPack, 'pieces per pack');
  return roundKobo(packCost / piecesPerPack);
}

/**
 * Weighted average buying price after new stock arrives.
 * 32 left at ₦230 + 80 new at ₦280 → (32×230 + 80×280) / 112 = ₦265.71…
 *
 * If the shelf was empty or below zero (sold offline before stock was entered), the old price
 * tells us nothing, so the new batch's price is used.
 */
export function weightedAverageCost(
  current: { pieces: number; avgCost: Kobo },
  added: { pieces: number; totalCost: Kobo },
): Kobo {
  assertPositiveWhole(added.pieces, 'pieces added');
  if (current.pieces <= 0) return roundKobo(added.totalCost / added.pieces);
  const total = current.pieces * current.avgCost + added.totalCost;
  return roundKobo(total / (current.pieces + added.pieces));
}

export type BuyingPriceChange =
  | { kind: 'same' }
  | { kind: 'cheaper'; from: Kobo; to: Kobo }
  /** "You paid more this time": ₦230 → ₦280 a piece. */
  | { kind: 'paid-more'; from: Kobo; to: Kobo; marginNow: Kobo; suggestedPrice: Kobo };

/**
 * Compares this batch's piece cost with the last one, and when it went up suggests a new selling price
 * that keeps the same mark-up, rounded DOWN to a tidy step (default ₦10) so it's a price people say.
 * ₦230 → ₦280 selling at ₦300: 300 × 280/230 = ₦365.21 → suggest ₦360.
 */
export function compareBuyingPrice(input: {
  lastCost: Kobo;
  newCost: Kobo;
  sellingPrice: Kobo;
  step?: Kobo;
}): BuyingPriceChange {
  const { lastCost, newCost, sellingPrice, step = naira(10) } = input;
  if (newCost === lastCost || lastCost <= 0) return { kind: 'same' };
  if (newCost < lastCost) return { kind: 'cheaper', from: lastCost, to: newCost };
  const keepMarkup = (sellingPrice * newCost) / lastCost;
  const suggested = Math.max(floorToStep(keepMarkup, step), newCost);
  return { kind: 'paid-more', from: lastCost, to: newCost, marginNow: sellingPrice - newCost, suggestedPrice: suggested };
}

/** "Selling at ₦300 is below the ₦320 cost. You would lose ₦20 on every piece." */
export function sellingBelowCost(sellingPrice: Kobo, cost: Kobo): { below: boolean; lossPerPiece: Kobo } {
  const below = sellingPrice < cost;
  return { below, lossPerPiece: below ? cost - sellingPrice : 0 };
}

/* ---------- Shop totals ---------- */

export type ShelfItem = { pieces: number; sellingPrice: Kobo; avgCost: Kobo; lowStockLevel: number };

/** "Stock on shelf is worth": everything left, at the shop's selling prices. Negative stock counts as 0. */
export const stockOnShelfWorth = (items: readonly ShelfItem[]): Kobo =>
  sum(items.map((i) => Math.max(i.pieces, 0) * i.sellingPrice));

/** "Money spent" on stock: the total paid for every batch ever added (or in a period). */
export const moneySpent = (batches: readonly { totalCost: Kobo }[]): Kobo => sum(batches.map((b) => b.totalCost));

export type StockLevel = 'out' | 'low' | 'ok';

/** Out at 0 or below; Low at or under the "warn me at" level. */
export function stockLevel(pieces: number, lowStockLevel: number): StockLevel {
  if (pieces <= 0) return 'out';
  if (pieces <= lowStockLevel) return 'low';
  return 'ok';
}

/* ---------- guards ---------- */

function assertWhole(n: number, what: string) {
  if (!Number.isInteger(n)) throw new RangeError(`${what} must be a whole number, got ${n}`);
}

function assertPositiveWhole(n: number, what: string) {
  if (!Number.isInteger(n) || n <= 0) throw new RangeError(`${what} must be a whole number above 0, got ${n}`);
}
