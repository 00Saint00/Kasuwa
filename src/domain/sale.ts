/**
 * A sale: its lines, its payments (one or several), and price changes made at the till.
 */
import { sum, type Kobo } from './money.ts';

export type PaymentMethod = 'cash' | 'transfer' | 'pos';

export const PRICE_CHANGE_REASONS = ['bargained', 'regular-customer', 'bought-many', 'damaged-item', 'other'] as const;
export type PriceChangeReason = (typeof PRICE_CHANGE_REASONS)[number];

export type SaleLine = {
  itemId: string;
  qty: number;
  /** The owner's selling price at the time of sale. */
  listPrice: Kobo;
  /** What the customer actually paid per piece (equals listPrice unless the price was changed). */
  unitPrice: Kobo;
  /** Weighted average buying price at the time of sale — saved so later price changes never rewrite old profit. */
  unitCost: Kobo;
  priceChangeReason?: PriceChangeReason;
};

export type Payment = { method: PaymentMethod; amount: Kobo };

export const lineTotal = (line: Pick<SaleLine, 'qty' | 'unitPrice'>): Kobo => line.qty * line.unitPrice;

export const saleTotal = (lines: readonly Pick<SaleLine, 'qty' | 'unitPrice'>[]): Kobo => sum(lines.map(lineTotal));

/* ---------- Split payments ---------- */

export type PaymentCheck = {
  total: Kobo;
  covered: Kobo;
  /** Still to cover. 0 when it adds up. */
  remaining: Kobo;
  /** Entered more than the total. */
  over: Kobo;
  /** Confirm is allowed only when this is true. */
  ok: boolean;
  problem?: 'nothing-to-pay' | 'empty-payment' | 'not-whole-kobo' | 'short' | 'over' | 'same-method-twice';
};

/**
 * Cash + transfer + POS must add up to the sale total exactly before Confirm is allowed.
 * "₦4,500 of ₦4,500 covered" → ok. "₦500 still to cover" → not ok.
 * Change given back in cash is not a payment line: record what the shop kept.
 */
export function checkPayments(total: Kobo, payments: readonly Payment[]): PaymentCheck {
  const covered = sum(payments.map((p) => p.amount));
  const base = { total, covered, remaining: Math.max(total - covered, 0), over: Math.max(covered - total, 0) };

  if (total <= 0) return { ...base, ok: false, problem: 'nothing-to-pay' };
  if (payments.some((p) => !Number.isInteger(p.amount))) return { ...base, ok: false, problem: 'not-whole-kobo' };
  if (payments.length === 0 || payments.some((p) => p.amount <= 0)) return { ...base, ok: false, problem: 'empty-payment' };
  if (new Set(payments.map((p) => p.method)).size !== payments.length)
    return { ...base, ok: false, problem: 'same-method-twice' };
  if (covered < total) return { ...base, ok: false, problem: 'short' };
  if (covered > total) return { ...base, ok: false, problem: 'over' };
  return { ...base, ok: true };
}

/**
 * Split entry fills the last method automatically: Cash ₦1,000 typed on a ₦4,500 sale → Transfer "auto" ₦3,500.
 * Returns the payments with `autoMethod` set to whatever is left (dropped if nothing is left).
 */
export function fillRemaining(total: Kobo, typed: readonly Payment[], autoMethod: PaymentMethod): Payment[] {
  const others = typed.filter((p) => p.method !== autoMethod);
  const left = total - sum(others.map((p) => p.amount));
  return left > 0 ? [...others, { method: autoMethod, amount: left }] : others;
}

/** One method for the whole sale — the common case. */
export const payAllWith = (total: Kobo, method: PaymentMethod): Payment[] => [{ method, amount: total }];

/* ---------- Price changes at the till ---------- */

export type MinimumPriceRule =
  /** Each item's own minimum price (shop settings: "Use each item's minimum price"). */
  | { kind: 'item-minimum' }
  /** "No more than 10% off" the selling price. */
  | { kind: 'max-percent-off'; percent: number };

/** The lowest price allowed without the owner being flagged. */
export function lowestAllowedPrice(listPrice: Kobo, itemMinPrice: Kobo | null, rule: MinimumPriceRule): Kobo {
  if (rule.kind === 'max-percent-off') return Math.ceil((listPrice * (100 - rule.percent)) / 100);
  return itemMinPrice ?? listPrice;
}

export type PriceChangeCheck = {
  kind: 'unchanged' | 'raised' | 'lowered' | 'below-minimum';
  /** Below the owner's minimum the reason is required; otherwise optional. */
  reasonRequired: boolean;
  /** The owner sees it flagged (sale detail, price changes list, handover). */
  flagForOwner: boolean;
  canSave: boolean;
  problem?: 'not-allowed' | 'not-a-price' | 'choose-a-reason';
};

/**
 * Staff may change a price with a reason; below the owner's minimum the reason is required and the owner sees it.
 * Owners can always change prices. Staff only when the shop allows it ("Let staff change prices").
 */
export function checkPriceChange(input: {
  listPrice: Kobo;
  lowestAllowed: Kobo;
  newPrice: Kobo;
  reason?: PriceChangeReason | null;
  byOwner: boolean;
  staffMayChangePrices: boolean;
}): PriceChangeCheck {
  const { listPrice, lowestAllowed, newPrice, reason, byOwner, staffMayChangePrices } = input;

  if (!byOwner && !staffMayChangePrices && newPrice !== listPrice)
    return { kind: 'unchanged', reasonRequired: false, flagForOwner: false, canSave: false, problem: 'not-allowed' };
  if (!Number.isInteger(newPrice) || newPrice <= 0)
    return { kind: 'unchanged', reasonRequired: false, flagForOwner: false, canSave: false, problem: 'not-a-price' };

  if (newPrice === listPrice) return { kind: 'unchanged', reasonRequired: false, flagForOwner: false, canSave: true };
  if (newPrice > listPrice) return { kind: 'raised', reasonRequired: false, flagForOwner: false, canSave: true };

  if (newPrice >= lowestAllowed) return { kind: 'lowered', reasonRequired: false, flagForOwner: false, canSave: true };

  const hasReason = Boolean(reason);
  return {
    kind: 'below-minimum',
    reasonRequired: true,
    flagForOwner: true,
    canSave: hasReason,
    problem: hasReason ? undefined : 'choose-a-reason',
  };
}

/** "3 price changes today · ₦600 less than your prices". Raised prices don't cancel out discounts. */
export function discountSummary(lines: readonly SaleLine[]): { changes: number; lessThanYourPrices: Kobo } {
  const lowered = lines.filter((l) => l.unitPrice < l.listPrice);
  return {
    changes: lines.filter((l) => l.unitPrice !== l.listPrice).length,
    lessThanYourPrices: sum(lowered.map((l) => (l.listPrice - l.unitPrice) * l.qty)),
  };
}

/* ---------- Cart warnings ---------- */

/**
 * "Only 2 left in stock — check the shelf before you confirm."
 * A warning, never a block: records can be behind the shelf, especially offline.
 */
export function shelfWarning(qty: number, piecesLeft: number): { warn: boolean; piecesLeft: number } {
  return { warn: qty > piecesLeft, piecesLeft: Math.max(piecesLeft, 0) };
}
