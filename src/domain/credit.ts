/**
 * Pay later: who owes the shop, since when, and what they have paid.
 *
 * - A Pay later sale counts in full as money made on the day, and the stock goes down then.
 * - The Pay later part is not expected in that day's end of day.
 * - When the customer pays, it is "money collected for an earlier sale": it goes into that day's end of day,
 *   but it is not a new sale, so money made and stock don't change again.
 * - Nothing is ticked off by hand: once the payments add up, the customer is "Paid in full" on that date.
 */
import { sum, type Kobo } from './money.ts';
import { payLaterAmount, type MoneyInMethod, type Payment } from './sale.ts';

export type CreditSale = { id: string; at: Date; voided: boolean; payments: readonly Payment[] };
export type DebtPayment = { id: string; at: Date; amount: Kobo; method: MoneyInMethod };

export type LedgerEntry =
  | { kind: 'sale'; at: Date; id: string; amount: Kobo; balance: Kobo }
  | { kind: 'payment'; at: Date; id: string; amount: Kobo; method: MoneyInMethod; balance: Kobo };

export type CustomerBalance = {
  /** Still owed now. Never below 0. */
  owed: Kobo;
  /** Paid more than they owed (e.g. a Pay later sale was voided after they paid). The shop owes this back. */
  overpaid: Kobo;
  totalCredit: Kobo;
  totalPaid: Kobo;
  /** The oldest Pay later sale not yet covered by payments ("owes since 3 Dec"). Null when nothing is owed. */
  owedSince: Date | null;
  /** When the payments first covered everything owed. Null while anything is still owed, or if they never owed. */
  paidInFullOn: Date | null;
  /** Oldest first, with what was owed after each line: the customer's report. */
  ledger: LedgerEntry[];
};

/** Voided sales are left out: a voided Pay later sale is no longer owed. */
export function customerBalance(sales: readonly CreditSale[], payments: readonly DebtPayment[]): CustomerBalance {
  const credits = sales
    .filter((s) => !s.voided && payLaterAmount(s.payments) > 0)
    .map((s) => ({ kind: 'sale' as const, at: s.at, id: s.id, amount: payLaterAmount(s.payments) }));
  const paid = payments.map((p) => ({ kind: 'payment' as const, at: p.at, id: p.id, amount: p.amount, method: p.method }));

  // Same moment: the sale comes before a payment against it.
  const events = [...credits, ...paid].sort((a, b) => a.at.getTime() - b.at.getTime() || (a.kind === 'sale' ? -1 : 1));

  let balance = 0;
  let paidInFullOn: Date | null = null;
  const ledger: LedgerEntry[] = events.map((e) => {
    balance += e.kind === 'sale' ? e.amount : -e.amount;
    if (e.kind === 'payment' && balance <= 0 && paidInFullOn === null) paidInFullOn = e.at;
    if (e.kind === 'sale' && balance > 0) paidInFullOn = null;
    return { ...e, balance: Math.max(balance, 0) };
  });

  const totalCredit = sum(credits.map((c) => c.amount));
  const totalPaid = sum(paid.map((p) => p.amount));
  const owed = Math.max(totalCredit - totalPaid, 0);

  // Payments clear the oldest sales first, so "since" is the first sale the payments haven't covered.
  let covered = totalPaid;
  let owedSince: Date | null = null;
  for (const c of [...credits].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    if (covered >= c.amount) {
      covered -= c.amount;
      continue;
    }
    owedSince = c.at;
    break;
  }

  return {
    owed,
    overpaid: Math.max(totalPaid - totalCredit, 0),
    totalCredit,
    totalPaid,
    owedSince: owed > 0 ? owedSince : null,
    paidInFullOn: owed === 0 && totalCredit > 0 ? paidInFullOn : null,
    ledger,
  };
}

export type DebtPaymentCheck = { ok: boolean; problem?: 'nothing-owed' | 'no-amount' | 'not-whole-naira' | 'more-than-owed'; left: Kobo };

/**
 * Payment received: any amount up to what is owed (part payments are normal).
 * More than owed is refused, so the record never says the shop owes the customer by mistake.
 */
export function checkDebtPayment(owed: Kobo, amount: Kobo | null): DebtPaymentCheck {
  const a = amount ?? 0;
  if (owed <= 0) return { ok: false, problem: 'nothing-owed', left: 0 };
  if (a <= 0) return { ok: false, problem: 'no-amount', left: owed };
  if (!Number.isInteger(a)) return { ok: false, problem: 'not-whole-naira', left: owed };
  if (a > owed) return { ok: false, problem: 'more-than-owed', left: owed };
  return { ok: true, left: owed - a };
}

/** Whole days between two moments by calendar date: "owing for 5 days". */
export function daysOwing(since: Date, now: Date): number {
  const a = new Date(since.getFullYear(), since.getMonth(), since.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.max(0, Math.round((b - a) / 86_400_000));
}
