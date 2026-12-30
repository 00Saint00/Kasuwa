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

/**
 * A line sold by the whole carton (or crate, pack, bag). Stock is always counted in pieces, so `qty` on the line
 * stays in pieces: 2 cartons of 24 is 48. The prices here are for one carton, and they are what the money is
 * worked out from: ₦25,000 for 24 doesn't divide evenly, so a price per piece would lose a little.
 */
export type PackSale = {
  word: string;
  /** Pieces in one, on the day it was sold. */
  size: number;
  listPrice: Kobo;
  price: Kobo;
};

/** "3 for ₦100" is sold the same way as a carton: this word, with its own size and price. Never a carton's word. */
export const GROUP_WORD = 'group';

/** "carton", or "group of 3": a group's size is part of its name, because it isn't how the product comes. */
export const packName = (pack: { word: string; size: number }): string =>
  pack.word === GROUP_WORD ? `${GROUP_WORD} of ${pack.size}` : pack.word;

export type SaleLine = {
  itemId: string;
  /** Always in pieces. */
  qty: number;
  /** The owner's selling price at the time of sale. */
  listPrice: Kobo;
  /** What the customer actually paid per piece (equals listPrice unless the price was changed). */
  unitPrice: Kobo;
  /** Weighted average buying price at the time of sale — saved so later price changes never rewrite old profit. */
  unitCost: Kobo;
  priceChangeReason?: PriceChangeReason;
  /** Set when it was sold by the carton. unitPrice and listPrice are then the price per piece, rounded. */
  pack?: PackSale;
};

export type Payment = { method: PaymentMethod; amount: Kobo };

type Counted = Pick<SaleLine, 'qty' | 'pack'>;
type Priced = Counted & Pick<SaleLine, 'unitPrice'>;
type Listed = Counted & Pick<SaleLine, 'listPrice'>;

/** How many were sold, in what they were sold by: cartons or pieces. */
export const lineCount = (line: Counted): number => (line.pack ? line.qty / line.pack.size : line.qty);
/** The price of one carton or one piece, whichever it was sold by. */
export const linePrice = (line: Priced): Kobo => line.pack?.price ?? line.unitPrice;
export const lineListPrice = (line: Listed): Kobo => line.pack?.listPrice ?? line.listPrice;

export const lineTotal = (line: Priced): Kobo => lineCount(line) * linePrice(line);
/** What the line would have come to at the owner's prices. */
export const lineListTotal = (line: Listed): Kobo => lineCount(line) * lineListPrice(line);
/** How much less than the owner's price it came to. A raised price is 0. */
export const lineDiscount = (line: Priced & Listed): Kobo => Math.max(lineListTotal(line) - lineTotal(line), 0);
export const linePriceChanged = (line: Priced & Listed): boolean => linePrice(line) !== lineListPrice(line);

export const saleTotal = (lines: readonly Priced[]): Kobo => sum(lines.map(lineTotal));

/** Pieces, groups and cartons of the same product are separate lines in one sale. This tells them apart. */
export const lineKey = (line: { itemId: string; pack?: { word: string; size: number } }): string =>
  !line.pack ? line.itemId : `${line.itemId}|${line.pack.word === GROUP_WORD ? packName(line.pack) : 'pack'}`;

/** The owner's price for `size` together: their group price if they set one for that many, or one by one. */
export const ownersPriceFor = (item: { sellingPrice: Kobo; groupSize?: number; groupPrice?: Kobo }, size: number): Kobo =>
  item.groupPrice && item.groupSize === size ? item.groupPrice : item.sellingPrice * size;

/**
 * The owner hasn't set "3 for ₦100", so the seller types it: singles in the cart become groups at that price.
 * 7 singles as groups of 3 is 2 groups and 1 single. `ownersPrice` is for one group (see
 * ownersPriceFor), so a lower price shows as a price change like any other.
 */
export function groupSingles(
  line: { itemId: string; qty: number },
  size: number,
  price: Kobo,
  ownersPrice: Kobo,
): { group: { itemId: string; qty: number; unitPrice: Kobo; pack: PackSale }; singlesLeft: number } {
  const groups = Math.max(1, Math.floor(line.qty / size));
  return {
    group: {
      itemId: line.itemId,
      qty: groups * size,
      unitPrice: Math.round(price / size),
      pack: { word: GROUP_WORD, size, listPrice: ownersPrice, price },
    },
    singlesLeft: Math.max(line.qty - groups * size, 0),
  };
}

/**
 * What this shop last sold `size` of a product together for, so nobody types "3 for ₦100" twice. It only repeats
 * what somebody in this shop typed: never worked out, never from another shop. Null if they never have.
 */
export function lastGroupPrice(
  sales: readonly { at: Date; voided: boolean; lines: readonly { itemId: string; pack?: PackSale }[] }[],
  itemId: string,
  size: number,
): { price: Kobo; at: Date } | null {
  let last: { price: Kobo; at: Date } | null = null;
  for (const s of sales) {
    if (s.voided || (last && s.at <= last.at)) continue;
    const line = s.lines.findLast((l) => l.itemId === itemId && l.pack?.word === GROUP_WORD && l.pack.size === size);
    if (line?.pack) last = { price: line.pack.price, at: s.at };
  }
  return last;
}

/** The same line with another count or price, in what it was sold by. */
export const withCount = <T extends Counted>(line: T, count: number): T => ({ ...line, qty: count * (line.pack?.size ?? 1) });
export const withPrice = <T extends Priced>(line: T, price: Kobo): T =>
  line.pack
    ? { ...line, unitPrice: Math.round(price / line.pack.size), pack: { ...line.pack, price } }
    : { ...line, unitPrice: price };

/** "2 cartons", or just "3" for pieces. */
export const countText = (count: number, word?: string): string => (word ? `${count} ${word}${count === 1 ? '' : 's'}` : String(count));
/** "3", "2 cartons" or "2 groups of 3". */
export const lineCountText = (line: Counted): string =>
  countText(lineCount(line), line.pack?.word) + (line.pack?.word === GROUP_WORD ? ` of ${line.pack.size}` : '');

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
  return {
    changes: lines.filter(linePriceChanged).length,
    lessThanYourPrices: sum(lines.map(lineDiscount)),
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
