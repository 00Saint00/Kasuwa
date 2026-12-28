/**
 * Fixing a sale after it was recorded. Staff can fix their own sales on the same day, until they send
 * their end-of-day handover. They can never delete a sale — they ask the owner to void it.
 * Every fix keeps the "before" so the owner sees exactly what changed.
 */
import { checkPayments, lineCount, lineKey, linePrice, saleTotal, type Payment, type PaymentCheck, type SaleLine } from './sale.ts';
import type { Kobo } from './money.ts';

export const SALE_EDIT_REASONS = ['wrong-quantity', 'wrong-price', 'wrong-payment', 'customer-returned', 'other'] as const;
export type SaleEditReason = (typeof SALE_EDIT_REASONS)[number];

export const VOID_REQUEST_REASONS = ['recorded-twice', 'customer-changed-mind', 'wrong-sale', 'other'] as const;
export type VoidRequestReason = (typeof VOID_REQUEST_REASONS)[number];

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** How long after a sale staff can still ask the owner to change or cancel it. */
export const ASK_OWNER_DAYS = 7;

export type EditPermission =
  /** `needsOwner`: the change is sent to the owner, and counts only when they approve it. */
  | { ok: true; needsOwner: boolean }
  | { ok: false; why: 'voided' | 'not-yours' | 'too-old' };

/**
 * Owners can change any sale that isn't voided. Staff change their own sale themselves (fix it or cancel it) until
 * they send that day's end of day. After that, or on a later day, for up to a week, they can only ask the owner.
 */
export function canEditSale(input: {
  sale: { at: Date; staffId: string; voided: boolean };
  personId: string;
  byOwner: boolean;
  now: Date;
  handoverSent: boolean;
}): EditPermission {
  const { sale, personId, byOwner, now, handoverSent } = input;
  if (sale.voided) return { ok: false, why: 'voided' };
  if (byOwner) return { ok: true, needsOwner: false };
  if (sale.staffId !== personId) return { ok: false, why: 'not-yours' };
  if (sameDay(sale.at, now) && !handoverSent) return { ok: true, needsOwner: false };
  if (now.getTime() - sale.at.getTime() > ASK_OWNER_DAYS * 24 * 60 * 60 * 1000) return { ok: false, why: 'too-old' };
  return { ok: true, needsOwner: true };
}

export type SaleChange =
  // `packWord` is set when it was sold by the carton: the numbers and prices are then cartons.
  | { kind: 'qty'; itemId: string; packWord?: string; from: number; to: number }
  | { kind: 'removed'; itemId: string; packWord?: string; qty: number }
  | { kind: 'price'; itemId: string; packWord?: string; from: Kobo; to: Kobo }
  | { kind: 'payment'; from: Payment[]; to: Payment[] }
  | { kind: 'total'; from: Kobo; to: Kobo };

const samePayments = (a: readonly Payment[], b: readonly Payment[]) =>
  a.length === b.length && a.every((p) => b.some((q) => q.method === p.method && q.amount === p.amount));

/** What changed, in order: each item, then how they paid, then the total. Empty when nothing changed. */
export function describeSaleEdit(
  before: { lines: readonly SaleLine[]; payments: readonly Payment[] },
  after: { lines: readonly SaleLine[]; payments: readonly Payment[] },
): SaleChange[] {
  const changes: SaleChange[] = [];
  for (const b of before.lines) {
    const a = after.lines.find((l) => lineKey(l) === lineKey(b));
    const which = { itemId: b.itemId, ...(b.pack ? { packWord: b.pack.word } : {}) };
    if (!a) {
      changes.push({ kind: 'removed', ...which, qty: lineCount(b) });
      continue;
    }
    if (a.qty !== b.qty) changes.push({ kind: 'qty', ...which, from: lineCount(b), to: lineCount(a) });
    if (linePrice(a) !== linePrice(b)) changes.push({ kind: 'price', ...which, from: linePrice(b), to: linePrice(a) });
  }
  // Paid all in one way, still the same way: only the amount followed the total, which is shown below.
  const sameSingleMethod =
    before.payments.length === 1 && after.payments.length === 1 && before.payments[0].method === after.payments[0].method;
  if (!sameSingleMethod && !samePayments(before.payments, after.payments))
    changes.push({ kind: 'payment', from: [...before.payments], to: [...after.payments] });
  const from = saleTotal(before.lines);
  const to = saleTotal(after.lines);
  if (from !== to) changes.push({ kind: 'total', from, to });
  return changes;
}

export type SaleEditCheck = {
  ok: boolean;
  changes: SaleChange[];
  payment: PaymentCheck;
  problem?: 'no-items' | 'not-whole-pieces' | 'nothing-changed' | 'payments' | 'added-items' | 'choose-a-reason';
};

/**
 * A fix can lower quantities, remove items, change prices or change how they paid. It can't add new items —
 * that's a new sale. At least one item must stay (removing everything is a void, which the owner does).
 * Payments must add up to the new total, and a reason is required.
 */
export function checkSaleEdit(
  before: { lines: readonly SaleLine[]; payments: readonly Payment[] },
  after: { lines: readonly SaleLine[]; payments: readonly Payment[] },
  reason: SaleEditReason | null | undefined,
): SaleEditCheck {
  const changes = describeSaleEdit(before, after);
  const payment = checkPayments(saleTotal(after.lines), after.payments);
  const result = (problem?: SaleEditCheck['problem']): SaleEditCheck => ({ ok: !problem, changes, payment, problem });

  if (after.lines.length === 0) return result('no-items');
  if (after.lines.some((l) => !Number.isInteger(l.qty) || !Number.isInteger(lineCount(l)) || l.qty <= 0)) return result('not-whole-pieces');
  if (after.lines.some((a) => !before.lines.some((b) => lineKey(b) === lineKey(a)))) return result('added-items');
  if (changes.length === 0) return result('nothing-changed');
  if (!payment.ok) return result('payments');
  if (!reason) return result('choose-a-reason');
  return result();
}
