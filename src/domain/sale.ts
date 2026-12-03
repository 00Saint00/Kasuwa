/**
 * A sale: its lines, its payments (one or several), and price changes made at the till.
 */
import { sum, type Kobo } from './money.ts';

/**
 * How a customer paid. "later" is Pay later: the customer takes the goods now and owes the shop.
 * It counts as money made on the day of the sale, but nobody hands that money over until the customer pays.
 */
export type PaymentMethod = 'cash' | 'transfer' | 'pos' | 'later';

/** The ways money actually reaches the shop (everything except Pay later). */
export type MoneyInMethod = Exclude<PaymentMethod, 'later'>;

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

export type PriceChangeCheck = {
  kind: 'unchanged' | 'raised' | 'lowered';
  /** A salesperson lowering a price must say why. Owners never have to. */
  reasonRequired: boolean;
  /** The owner sees it flagged (sale detail, price changes list, handover). */
  flagForOwner: boolean;
  canSave: boolean;
  problem?: 'not-allowed' | 'not-a-price' | 'choose-a-reason';
};

/**
 * There is no "lowest price". Any price a salesperson lowers needs a reason, and the owner sees every one,
 * with how much less than the owner's price it came to. Owners can change prices freely (a reason is optional).
 * Raising a price never needs a reason. Staff can only change prices when the shop allows it.
 */
export function checkPriceChange(input: {
  listPrice: Kobo;
  newPrice: Kobo;
  reason?: PriceChangeReason | null;
  byOwner: boolean;
  staffMayChangePrices: boolean;
}): PriceChangeCheck {
  const { listPrice, newPrice, reason, byOwner, staffMayChangePrices } = input;

  if (!byOwner && !staffMayChangePrices && newPrice !== listPrice)
    return { kind: 'unchanged', reasonRequired: false, flagForOwner: false, canSave: false, problem: 'not-allowed' };
  if (!Number.isInteger(newPrice) || newPrice <= 0)
    return { kind: 'unchanged', reasonRequired: false, flagForOwner: false, canSave: false, problem: 'not-a-price' };

  if (newPrice === listPrice) return { kind: 'unchanged', reasonRequired: false, flagForOwner: false, canSave: true };
  if (newPrice > listPrice) return { kind: 'raised', reasonRequired: false, flagForOwner: false, canSave: true };

  if (byOwner) return { kind: 'lowered', reasonRequired: false, flagForOwner: false, canSave: true };

  const hasReason = Boolean(reason);
  return {
    kind: 'lowered',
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

/** How much came in by each method across some sales: { cash, transfer, pos, later }. */
export function soldByMethod(sales: readonly { payments: readonly Payment[] }[]): Record<PaymentMethod, Kobo> {
  const out: Record<PaymentMethod, Kobo> = { cash: 0, transfer: 0, pos: 0, later: 0 };
  for (const s of sales) for (const p of s.payments) out[p.method] += p.amount;
  return out;
}

/* ---------- Pay later ---------- */

/** What the customer still owes from this sale (the Pay later part). */
export const payLaterAmount = (payments: readonly Payment[]): Kobo =>
  sum(payments.filter((p) => p.method === 'later').map((p) => p.amount));

/** A sale with any Pay later must say who owes it, or the money can never be collected. */
export const needsCustomer = (payments: readonly Payment[]): boolean => payLaterAmount(payments) > 0;
