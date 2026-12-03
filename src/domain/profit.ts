/**
 * Profit = money made − cost of items sold − shop expenses.
 * Cost of items sold uses the buying price SAVED ON EACH SALE LINE, so a later price change
 * never rewrites last month's profit.
 */
import { sum, type Kobo } from './money.ts';
import { lineTotal, type Payment, type PaymentMethod, type SaleLine } from './sale.ts';

export type RecordedSale = {
  voided: boolean;
  lines: readonly Pick<SaleLine, 'qty' | 'unitPrice' | 'unitCost'>[];
  payments: readonly Payment[];
};

export type Expense = { amount: Kobo };

export type ProfitSummary = {
  /** "Money made": what customers paid. */
  moneyMade: Kobo;
  /** What the sold items cost the shop to buy. */
  costOfItemsSold: Kobo;
  shopExpenses: Kobo;
  /** Can be negative — shown honestly, never hidden. */
  profit: Kobo;
  salesCount: number;
};

/** Voided sales are left out of every figure (they stay in the log). */
export function profitSummary(sales: readonly RecordedSale[], expenses: readonly Expense[]): ProfitSummary {
  const kept = sales.filter((s) => !s.voided);
  const lines = kept.flatMap((s) => s.lines);
  const moneyMade = sum(lines.map(lineTotal));
  const costOfItemsSold = sum(lines.map((l) => l.qty * l.unitCost));
  const shopExpenses = sum(expenses.map((e) => e.amount));
  return {
    moneyMade,
    costOfItemsSold,
    shopExpenses,
    profit: moneyMade - costOfItemsSold - shopExpenses,
    salesCount: kept.length,
  };
}

export type PaymentBreakdown = Record<PaymentMethod, { amount: Kobo; percent: number }>;

/**
 * "How they paid": Cash ₦18,400 48% · Transfer ₦14,200 37% · POS ₦5,900 15% (plus Pay later when there is any).
 * Percentages are whole numbers that always add up to 100 (largest-remainder rounding).
 */
export function paymentBreakdown(sales: readonly RecordedSale[]): PaymentBreakdown {
  const methods: PaymentMethod[] = ['cash', 'transfer', 'pos', 'later'];
  const payments = sales.filter((s) => !s.voided).flatMap((s) => s.payments);
  const amounts = methods.map((m) => sum(payments.filter((p) => p.method === m).map((p) => p.amount)));
  const total = sum(amounts);
  const percents = wholePercents(amounts, total);
  return Object.fromEntries(methods.map((m, i) => [m, { amount: amounts[i], percent: percents[i] }])) as PaymentBreakdown;
}

function wholePercents(values: number[], total: number): number[] {
  if (total <= 0) return values.map(() => 0);
  const exact = values.map((v) => (v / total) * 100);
  const floors = exact.map(Math.floor);
  let left = 100 - sum(floors);
  const order = exact.map((e, i) => ({ i, r: e - Math.floor(e) })).sort((a, b) => b.r - a.r);
  for (const { i } of order) {
    if (left <= 0) break;
    floors[i] += 1;
    left -= 1;
  }
  return floors;
}
