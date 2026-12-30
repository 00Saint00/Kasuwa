/**
 * Figures for screens, worked out from shop data with the tested rules in src/domain.
 * Pure functions: same data in, same figures out.
 */
import {
  checkHandover,
  checkMyDay,
  isCountLocked,
  reviewCounts,
  soldAroundCount,
  soldSince,
  type CountReview,
  customerBalance,
  DAYS_BEFORE_RANKINGS,
  countText,
  familyShares,
  lineCountText,
  lineDiscount,
  lineListTotal,
  linePriceChanged,
  lineTotal,
  saleTotal,
  notSelling,
  payLaterAmount,
  rankItems,
  type SellerSort,
  type Collected,
  type CustomerBalance,
  moneySpent,
  soldByMethod,
  staffMonth,
  paymentBreakdown,
  profitSummary,
  stockLevel,
  OTHER_FAMILY,
  sameName,
  stockOnShelfWorth,
  sum,
  type HandoverCheck,
  type Kobo,
  type MyDayCheck,
  type Payment,
  type PaymentMethod,
  type SaleChange,
  type StockLevel,
} from '@/domain';
import { formatKobo } from '@/lib/naira';
import { daysAgo, periodStart, startOfDay, type Period } from '@/lib/time';

import type { CountRequest, Customer, DebtPayment, Handover, Item, Sale, ShopData, StaffCount } from './types';

export const itemTitle = (data: ShopData, item: Item) => {
  const found = data.families.find((f) => f.id === item.familyId)?.name ?? '';
  // Products with no family sit under Other, but "Other" is not part of their name.
  const family = sameName(found, OTHER_FAMILY) ? '' : found;
  // "Milo 400g" in the Milo family stays "Milo 400g", not "Milo Milo 400g".
  if (family && item.name.toLowerCase().startsWith(family.toLowerCase())) return item.name;
  return `${family} ${item.name}`.trim();
};

export const findItem = (data: ShopData, id: string) => data.items.find((i) => i.id === id);

export const personName = (data: ShopData, id: string) => data.people.find((p) => p.id === id)?.name ?? 'Someone';

export const salesBetween = (data: ShopData, from: Date, to?: Date) =>
  data.sales.filter((s) => s.at >= from && (!to || s.at < to));

export const keptSales = (sales: readonly Sale[]) => sales.filter((s) => !s.voided);

export type HomeFigures = {
  moneyMade: Kobo;
  /** Money made − cost of items sold − shop expenses − stock missing (accepted from stock counts). */
  profit: Kobo;
  /** Value at buying price of pieces found missing in stock counts the owner accepted. */
  stockMissing: Kobo;
  shopExpenses: Kobo;
  moneySpent: Kobo;
  stockWorth: Kobo;
  salesCount: number;
};

export function homeFigures(data: ShopData, period: Period, now: Date): HomeFigures {
  const from = periodStart(period, now);
  const summary = profitSummary(
    salesBetween(data, from),
    data.expenses.filter((e) => e.at >= from),
  );
  const missing = stockMissing(data, from);
  return {
    moneyMade: summary.moneyMade,
    profit: summary.profit - missing,
    stockMissing: missing,
    shopExpenses: summary.shopExpenses,
    moneySpent: moneySpent(data.batches.filter((b) => b.at >= from)),
    stockWorth: stockOnShelfWorth(data.items),
    salesCount: summary.salesCount,
  };
}

/** Money spent on all stock ever added (Stock tab summary). */
export const allMoneySpent = (data: ShopData) => moneySpent(data.batches);

export const levelOf = (item: Item): StockLevel => stockLevel(item.pieces, item.lowStockLevel);

/** One product's own figures since `from`: the same sums as best sellers, so the two always agree. */
export function itemFigures(data: ShopData, itemId: string, from: Date) {
  const lines = keptSales(salesBetween(data, from)).flatMap((s) => s.lines.filter((l) => l.itemId === itemId));
  const { qty, value, profit } = rankItems(lines, [itemId], 'most-sold')[0];
  return { qty, value, profit };
}

/** When each item last sold (voided sales left out). */
export function lastSoldAt(data: ShopData): Map<string, Date> {
  const last = new Map<string, Date>();
  for (const s of keptSales(data.sales))
    for (const l of s.lines) {
      const was = last.get(l.itemId);
      if (!was || s.at > was) last.set(l.itemId, s.at);
    }
  return last;
}

/** Items with stock on the shelf that haven't sold in NOT_SELLING_DAYS (3 weeks). */
export function notSellingIds(data: ShopData, now: Date): Set<string> {
  return new Set(notSelling(data.items, lastSoldAt(data), now).map((r) => r.itemId));
}

/** Best and slow sellers for a period (screen 19). */
export function bestAndSlow(data: ShopData, period: Period, sort: SellerSort, now: Date) {
  const lines = keptSales(salesBetween(data, periodStart(period, now))).flatMap((s) => s.lines);
  const rankings = rankItems(lines, data.items.map((i) => i.id), sort);
  const families = familyShares(rankings, (id) => findItem(data, id)?.familyId ?? '');
  const first = data.sales.reduce<Date | null>((min, s) => (!min || s.at < min ? s.at : min), null);
  return {
    rankings,
    families,
    notSelling: notSelling(data.items, lastSoldAt(data), now),
    /** Fewer than a week of sales: "Check back in a week". */
    tooEarly: !first || first > daysAgo(now, DAYS_BEFORE_RANKINGS),
    soldAnything: lines.length > 0,
  };
}

export type TopSeller = { item: Item; qty: number; value: Kobo };

export function topSellers(data: ShopData, from: Date, limit = 3, to?: Date): TopSeller[] {
  const totals = new Map<string, { qty: number; value: Kobo }>();
  for (const s of keptSales(salesBetween(data, from, to))) {
    for (const l of s.lines) {
      const t = totals.get(l.itemId) ?? { qty: 0, value: 0 };
      totals.set(l.itemId, { qty: t.qty + l.qty, value: t.value + lineTotal(l) });
    }
  }
  return [...totals]
    .map(([id, t]) => ({ item: findItem(data, id)!, ...t }))
    .filter((t) => t.item)
    .sort((a, b) => b.qty - a.qty)
    .slice(0, limit);
}

/** "Indomie Chicken 70g ×3, Coke 50cl ×1". */
export function saleItemsText(data: ShopData, sale: Sale): string {
  return sale.lines
    .map((l) => {
      const item = findItem(data, l.itemId);
      return `${item ? itemTitle(data, item) : 'Item'} ×${lineCountText(l)}`;
    })
    .join(', ');
}

export const saleTotalOf = (sale: Sale): Kobo => saleTotal(sale.lines);

const METHOD_LABEL = { cash: 'Cash', transfer: 'Transfer', pos: 'POS', later: 'Pay later' } as const;

/** "Cash", "Cash + Transfer". */
export const paymentText = (sale: Sale) => sale.payments.map((p) => METHOD_LABEL[p.method]).join(' + ');

export const methodLabel = (m: keyof typeof METHOD_LABEL) => METHOD_LABEL[m];

export const hasPriceChange = (sale: Sale) => sale.lines.some(linePriceChanged);

export function periodPayments(data: ShopData, period: Period, now: Date) {
  return paymentBreakdown(salesBetween(data, periodStart(period, now)));
}

/** The 3 items most often sold in the last 7 days — the quick chips on Record sale. */
export function frequentItems(data: ShopData, now: Date): Item[] {
  return topSellers(data, daysAgo(now, 7), 3).map((t) => t.item);
}

export const wasEdited = (sale: Sale) => (sale.edits?.length ?? 0) > 0;

/** Sales a salesperson has asked the owner to void, newest first. */
export type StaffSaleChange = { sale: Sale; kind: 'fixed' | 'cancelled'; byId: string; at: Date };

/**
 * Sales staff fixed or cancelled themselves since `from` (before their end of day), newest first, so the owner
 * is told without going to look. Changes the owner approved are left out: she made those herself.
 */
export function staffSaleChanges(data: ShopData, from: Date): StaffSaleChange[] {
  const isOwner = (id: string) => data.people.find((p) => p.id === id)?.role === 'owner';
  const changes: StaffSaleChange[] = [];
  for (const sale of data.sales) {
    if (sale.voided && sale.voidedById && sale.voidedAt && sale.voidedAt >= from && !isOwner(sale.voidedById)) {
      changes.push({ sale, kind: 'cancelled', byId: sale.voidedById, at: sale.voidedAt });
      continue;
    }
    const last = (sale.edits ?? []).filter((e) => e.at >= from && !e.approvedById && !isOwner(e.byId)).at(-1);
    if (last) changes.push({ sale, kind: 'fixed', byId: last.byId, at: last.at });
  }
  return changes.sort((a, b) => b.at.getTime() - a.at.getTime());
}

/** Sales a salesperson asked the owner to cancel or change, newest first. */
export const saleRequests = (data: ShopData) => {
  const askedAt = (s: Sale) => Math.max(s.voidRequest?.at.getTime() ?? 0, s.changeRequest?.at.getTime() ?? 0);
  return data.sales.filter((s) => !s.voided && (s.voidRequest || s.changeRequest)).sort((a, b) => askedAt(b) - askedAt(a));
};

/** One line per change, in plain words: "Chicken 70g: 3 → 2", "Paid Cash → Transfer", "Total ₦1,250 → ₦950". */
export function saleChangeText(data: ShopData, change: SaleChange): string {
  const name = (id: string) => {
    const item = findItem(data, id);
    return item ? itemTitle(data, item) : 'Item';
  };
  const paid = (ps: readonly Payment[]) =>
    ps.length === 1 ? METHOD_LABEL[ps[0].method] : ps.map((p) => `${METHOD_LABEL[p.method]} ${formatKobo(p.amount)}`).join(' + ');
  switch (change.kind) {
    case 'qty':
      return `${name(change.itemId)}: ${countText(change.from, change.packWord)} → ${countText(change.to, change.packWord)}`;
    case 'removed':
      return `${name(change.itemId)}: removed (${countText(change.qty, change.packWord)})`;
    case 'price':
      return `${name(change.itemId)}: ${formatKobo(change.from)} → ${formatKobo(change.to)} ${change.packWord ? `a ${change.packWord}` : 'each'}`;
    case 'payment':
      return `Paid ${paid(change.from)} → ${paid(change.to)}`;
    case 'total':
      return `Total ${formatKobo(change.from)} → ${formatKobo(change.to)}`;
  }
}

/* ---------- End of day and handovers ---------- */

const covers = (h: Handover, sale: Sale) => sale.staffId === h.staffId && sale.at >= h.from && sale.at <= h.at;
const coversPayment = (h: Handover, p: DebtPayment) => p.byId === h.staffId && p.at >= h.from && p.at <= h.at;

/** Money taken in by each method from Pay later customers, in a list of payments. */
export function collectedByMethod(payments: readonly DebtPayment[]): Required<Collected> {
  const out = { cash: 0, transfer: 0, pos: 0 };
  for (const p of payments) out[p.method] += p.amount;
  return out;
}

/** Payments received a handover covers. */
export const paymentsInHandover = (data: ShopData, h: Handover) => data.debtPayments.filter((p) => coversPayment(h, p));

/** Payments received today by this person that aren't in a handover yet. */
export function paymentsNotHandedOver(data: ShopData, staffId: string, now: Date): DebtPayment[] {
  const today = startOfDay(now);
  return data.debtPayments.filter(
    (p) => p.byId === staffId && p.at >= today && !data.handovers.some((h) => coversPayment(h, p)),
  );
}

/** The salesperson's own handovers, oldest first. */
export const handoversOf = (data: ShopData, staffId: string) =>
  data.handovers.filter((h) => h.staffId === staffId).sort((a, b) => a.at.getTime() - b.at.getTime());

export const findHandover = (data: ShopData, id: string) => data.handovers.find((h) => h.id === id);

/** Sales a handover covers (voided ones included, so the owner can see them; totals leave them out). */
export const salesInHandover = (data: ShopData, h: Handover) => data.sales.filter((s) => covers(h, s));

/** Already in a handover, so the salesperson can no longer fix it. */
export const isHandedOver = (data: ShopData, sale: Sale) => data.handovers.some((h) => covers(h, sale));

/** Today's sales not yet in a handover, oldest first. */
export function notHandedOver(data: ShopData, staffId: string, now: Date): Sale[] {
  const today = startOfDay(now);
  return data.sales
    .filter((s) => s.staffId === staffId && s.at >= today && !isHandedOver(data, s))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** Handovers sent today by this person, newest last. */
export const handoversToday = (data: ShopData, staffId: string, now: Date) =>
  handoversOf(data, staffId).filter((h) => h.at >= startOfDay(now));

/** "Indomie Chicken 70g ×6 · ₦1,800" for each item across some sales. */
export function itemsSold(data: ShopData, sales: readonly Sale[]) {
  const byItem = new Map<string, { qty: number; value: Kobo }>();
  for (const s of keptSales(sales))
    for (const l of s.lines) {
      const row = byItem.get(l.itemId) ?? { qty: 0, value: 0 };
      byItem.set(l.itemId, { qty: row.qty + l.qty, value: row.value + lineTotal(l) });
    }
  return [...byItem].map(([itemId, row]) => {
    const item = findItem(data, itemId);
    return { itemId, title: item ? itemTitle(data, item) : 'Item', ...row };
  });
}

export type HandoverSummary = {
  handover: Handover;
  sales: Sale[];
  sold: Record<PaymentMethod, Kobo>;
  /** The salesperson's own view (cash and transfer against their sales). */
  mine: MyDayCheck;
  /** The owner's check: expected at your prices, price changes, recorded, handed over, missing. */
  check: HandoverCheck;
  priceChangeCount: number;
  editedCount: number;
  /** Money collected for earlier Pay later sales, by method. */
  collected: Required<Collected>;
  collectedPayments: DebtPayment[];
};

/**
 * Expected is what left the shelf at your prices. Until the closing stock count is built, "left the shelf"
 * is what was recorded as sold, so money missing is recorded cash and transfers that weren't handed over.
 * POS goes straight to the shop's account, so it counts as handed over.
 */
export function handoverSummary(data: ShopData, h: Handover): HandoverSummary {
  const sales = salesInHandover(data, h);
  const kept = keptSales(sales);
  const sold = soldByMethod(kept);
  const lines = kept.flatMap((s) => s.lines);
  const movements = lines.map((l) => ({ itemId: l.itemId, leftShelf: l.qty, sold: l.qty, listPrice: l.listPrice, listTotal: lineListTotal(l) }));
  const expected = sum(lines.map(lineListTotal));
  const recorded = sum(kept.map(saleTotalOf));
  const collectedPayments = paymentsInHandover(data, h);
  const collected = collectedByMethod(collectedPayments);
  return {
    handover: h,
    sales,
    sold,
    mine: checkMyDay(sold, { cash: h.cash, transfer: h.transfer }, collected),
    check: checkHandover({
      movements,
      recorded,
      priceChanges: expected - recorded,
      // POS goes straight to the shop's account, whether for a sale or an old Pay later.
      handedOver: { cash: h.cash, transfer: h.transfer, pos: sold.pos + collected.pos },
      payLater: sold.later,
      collected: collected.cash + collected.transfer + collected.pos,
    }),
    priceChangeCount: lines.filter(linePriceChanged).length,
    editedCount: sales.filter(wasEdited).length,
    collected,
    collectedPayments,
  };
}

/** Handovers waiting for the owner or flagged (still open), newest first. */
export const handoversToCheck = (data: ShopData) =>
  data.handovers.filter((h) => h.decision !== 'accepted').sort((a, b) => b.at.getTime() - a.at.getTime());

export type StaffDay = {
  day: Date;
  sales: Kobo;
  status: 'no-sales' | 'matches' | 'money-missing' | 'over' | 'not-sent';
  moneyMissing: Kobo;
  handoverIds: string[];
};

/** One row per day this month up to today, newest first, for one salesperson. */
export function staffMonthDays(data: ShopData, staffId: string, now: Date): StaffDay[] {
  const days: StaffDay[] = [];
  for (let d = startOfDay(now); d >= periodStart('month', now); d = daysAgo(d, 1)) {
    const next = new Date(d.getTime() + 24 * 3600_000);
    const daySales = keptSales(data.sales.filter((s) => s.staffId === staffId && s.at >= d && s.at < next));
    const hs = handoversOf(data, staffId).filter((h) => h.at >= d && h.at < next);
    const summaries = hs.map((h) => handoverSummary(data, h));
    const moneyMissing = sum(summaries.map((x) => x.check.moneyMissing));
    const over = sum(summaries.map((x) => x.check.over));
    const unsent = daySales.some((s) => !isHandedOver(data, s));
    days.push({
      day: d,
      sales: sum(daySales.map(saleTotalOf)),
      status: daySales.length === 0 ? 'no-sales' : moneyMissing > 0 ? 'money-missing' : unsent ? 'not-sent' : over > 0 ? 'over' : 'matches',
      moneyMissing,
      handoverIds: hs.map((h) => h.id),
    });
  }
  return days;
}

/** Month figures for the Staff tab and the staff month screen. */
export function staffMonthSummary(data: ShopData, staffId: string, now: Date) {
  const days = staffMonthDays(data, staffId, now);
  const checked = days.filter((d) => d.status !== 'not-sent');
  const end = new Date(startOfDay(now).getTime() + 24 * 3600_000);
  const monthSales = keptSales(
    data.sales.filter((s) => s.staffId === staffId && s.at >= periodStart('month', now) && s.at < end),
  );
  const lines = monthSales.flatMap((s) => s.lines);
  return {
    days,
    ...staffMonth(checked.map((d) => ({ status: d.status === 'not-sent' ? 'matches' : d.status, moneyMissing: d.moneyMissing }))),
    total: sum(monthSales.map(saleTotalOf)),
    sellingDays: days.filter((d) => d.sales > 0).length,
    discounts: sum(lines.map(lineDiscount)),
    edited: monthSales.filter(wasEdited).length,
  };
}

/* ---------- Stock counts ---------- */

/**
 * Value at the buying price of pieces found missing in counts the owner accepted (her own stock checks and
 * staff counts). Ignored differences are left out. Extra pieces found don't add to profit.
 */
export function stockMissing(data: ShopData, from: Date, to?: Date): Kobo {
  return sum(
    data.stockChecks
      .filter((c) => c.at >= from && (!to || c.at < to))
      .flatMap((c) => c.rows)
      .filter((r) => r.decision !== 'ignored' && r.counted < r.recorded)
      .map((r) => (r.recorded - r.counted) * r.unitCost),
  );
}

/** When each item was last counted by anyone (owner checks and staff counts). */
export function lastCountedAt(data: ShopData): Map<string, Date> {
  const last = new Map<string, Date>();
  const see = (id: string, at: Date) => {
    const was = last.get(id);
    if (!was || at > was) last.set(id, at);
  };
  for (const c of data.stockChecks) for (const r of c.rows) see(r.itemId, c.at);
  for (const c of data.staffCounts) see(c.itemId, c.at);
  return last;
}

export type CountToReview = {
  item: Item;
  /** Latest waiting count from each person, oldest first. */
  counts: StaffCount[];
  review: CountReview;
  /** Pieces sold after the earliest count: shows sales were allowed for. */
  soldSinceFirst: number;
  /** Pieces sold within a few minutes of any count: "check before you accept". */
  soldAround: number;
};

/** Staff counts waiting for the owner, one entry per item. Problems first, then the ones that all agree. */
export function countsToReview(data: ShopData): CountToReview[] {
  const byItem = new Map<string, StaffCount[]>();
  for (const c of data.staffCounts.filter((x) => x.status === 'waiting')) {
    byItem.set(c.itemId, [...(byItem.get(c.itemId) ?? []), c]);
  }
  const order: Record<CountReview['kind'], number> = { disagree: 0, missing: 1, extra: 2, matches: 3 };
  return [...byItem]
    .map(([itemId, all]) => {
      const item = findItem(data, itemId);
      if (!item) return null;
      // One count per person: their latest.
      const latest = new Map<string, StaffCount>();
      for (const c of all) if (!latest.get(c.byId) || c.at > latest.get(c.byId)!.at) latest.set(c.byId, c);
      const counts = [...latest.values()].sort((a, b) => a.at.getTime() - b.at.getTime());
      const sold = keptSales(data.sales).flatMap((s) =>
        s.lines.filter((l) => l.itemId === itemId).map((l) => ({ at: s.at, qty: l.qty })),
      );
      return {
        item,
        counts,
        review: reviewCounts(counts),
        soldSinceFirst: soldSince(counts[0].at, sold),
        soldAround: sum(counts.map((c) => soldAroundCount(c.at, sold))),
      };
    })
    .filter((x): x is CountToReview => x !== null)
    .sort((a, b) => order[a.review.kind] - order[b.review.kind]);
}

/** Count requests still open: not closed, made today, with at least one item nobody has counted since. */
export function openCountRequests(data: ShopData, now: Date): CountRequest[] {
  const today = startOfDay(now);
  return data.countRequests.filter(
    (r) =>
      !r.closed &&
      r.at >= today &&
      r.itemIds.some((id) => !data.staffCounts.some((c) => c.itemId === id && c.at >= r.at)),
  );
}

/** A salesperson's own counts today, with whether each can still be changed. Never shows the records. */
export function myCountsToday(data: ShopData, personId: string, now: Date) {
  const sent = data.handovers.filter((h) => h.staffId === personId).map((h) => h.at);
  return data.staffCounts
    .filter((c) => c.byId === personId && c.at >= startOfDay(now))
    .map((c) => ({ count: c, locked: c.status !== 'waiting' || isCountLocked(c, sent, now) }));
}

/* ---------- Monthly summary (screen 28) ---------- */

/**
 * One month for the owner: profit, money made, shop expenses, money spent on stock, top and slow items,
 * each salesperson's handovers, discounts and the prices the owner changed.
 * `monthStart` is the 1st of the month; figures stop at `now` when it is the current month.
 */
export function monthlySummary(data: ShopData, monthStart: Date, now: Date, withStaff: boolean) {
  const nextMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
  const current = now < nextMonth;
  const to = current ? undefined : nextMonth;
  /** The last moment the month covers, for the staff figures. */
  const last = current ? now : new Date(nextMonth.getTime() - 1);
  const inMonth = (d: Date) => d >= monthStart && d < nextMonth;

  const sales = salesBetween(data, monthStart, to);
  const summary = profitSummary(sales, data.expenses.filter((e) => inMonth(e.at)));
  const missing = stockMissing(data, monthStart, to);
  const lines = keptSales(sales).flatMap((s) => s.lines);

  return {
    current,
    profit: summary.profit - missing,
    stockMissing: missing,
    moneyMade: summary.moneyMade,
    shopExpenses: summary.shopExpenses,
    salesCount: summary.salesCount,
    moneySpent: moneySpent(data.batches.filter((b) => inMonth(b.at))),
    /** Always today's figure: what is on the shelf now. */
    stockWorth: stockOnShelfWorth(data.items),
    top: topSellers(data, monthStart, 3, to),
    slow: notSelling(data.items, lastSoldAt(data), now).slice(0, 3),
    staff: withStaff
      ? data.people
          .filter((p) => p.role !== 'owner' && p.active)
          .map((p) => ({ person: p, month: staffMonthSummary(data, p.id, last) }))
      : [],
    discounts: sum(lines.map(lineDiscount)),
    priceChanges: data.priceChanges.filter((c) => inMonth(c.at)).sort((a, b) => b.at.getTime() - a.at.getTime()),
  };
}

export type MonthlySummary = ReturnType<typeof monthlySummary>;

/** "₦4,500 missing" / "Money matched" / "No sales" for one handover check. */
export function handoverLine(check: Pick<HandoverCheck, 'status' | 'moneyMissing' | 'over'>) {
  if (check.status === 'money-missing') return `${formatKobo(check.moneyMissing)} missing`;
  if (check.status === 'over') return `${formatKobo(check.over)} more than the sales`;
  if (check.status === 'no-sales') return 'No sales';
  return 'Money matched';
}

/* ---------- Pay later: who owes you ---------- */

export const findCustomer = (data: ShopData, id: string | undefined) => (id ? data.customers.find((c) => c.id === id) : undefined);

export const customerName = (data: ShopData, id: string | undefined) => findCustomer(data, id)?.name ?? 'Customer';

/** Pay later sales for a customer, oldest first (voided ones included so they show in the report). */
export const customerSales = (data: ShopData, customerId: string) =>
  data.sales.filter((s) => s.customerId === customerId && payLaterAmount(s.payments) > 0).sort((a, b) => a.at.getTime() - b.at.getTime());

export const customerPayments = (data: ShopData, customerId: string) =>
  data.debtPayments.filter((p) => p.customerId === customerId).sort((a, b) => a.at.getTime() - b.at.getTime());

export type CustomerRow = { customer: Customer } & CustomerBalance;

export const balanceOf = (data: ShopData, customer: Customer): CustomerRow => ({
  customer,
  ...customerBalance(customerSales(data, customer.id), customerPayments(data, customer.id)),
});

/** Customers who still owe, longest owing first; and those who have paid off, most recent first. */
export function whoOwes(data: ShopData) {
  const rows = data.customers.map((c) => balanceOf(data, c));
  const owing = rows.filter((r) => r.owed > 0).sort((a, b) => a.owedSince!.getTime() - b.owedSince!.getTime());
  const paidOff = rows.filter((r) => r.paidInFullOn).sort((a, b) => b.paidInFullOn!.getTime() - a.paidInFullOn!.getTime());
  return { owing, paidOff, total: sum(owing.map((r) => r.owed)) };
}

/** Pay later given today (money made today that nobody has handed over yet). */
export const payLaterToday = (data: ShopData, now: Date) =>
  keptSales(salesBetween(data, startOfDay(now))).filter((s) => payLaterAmount(s.payments) > 0);

/* ---------- Notifications ---------- */

export type FeedKind = 'handover' | 'cancel-asked' | 'change-asked' | 'sale-fixed' | 'sale-cancelled' | 'count';

export type FeedEntry = {
  id: string;
  kind: FeedKind;
  at: Date;
  byId: string;
  /** Still waiting for the owner to do something. */
  open: boolean;
  /** One plain line under the title: "₦2,000 missing", "₦600 sale". */
  detail: string;
  /** The handover or sale it opens; counts open the review screen. */
  targetId?: string;
};

/**
 * What staff did that the owner should know about since `from`, newest first: end of day sent, sales fixed or
 * cancelled, requests, and stock counts. Things still waiting for her are marked open, whenever they happened.
 */
export function ownerFeed(data: ShopData, from: Date): FeedEntry[] {
  const feed: FeedEntry[] = [];
  for (const h of data.handovers) {
    const open = h.decision !== 'accepted';
    if (h.at < from && !open) continue;
    feed.push({ id: `h-${h.id}`, kind: 'handover', at: h.at, byId: h.staffId, open, detail: handoverLine(handoverSummary(data, h).check), targetId: h.id });
  }
  for (const s of saleRequests(data)) {
    const ask = (s.voidRequest ?? s.changeRequest)!;
    feed.push({
      id: `r-${s.id}`,
      kind: s.voidRequest ? 'cancel-asked' : 'change-asked',
      at: ask.at,
      byId: ask.byId,
      open: true,
      detail: `${formatKobo(saleTotalOf(s))} sale`,
      targetId: s.id,
    });
  }
  for (const c of staffSaleChanges(data, from)) {
    feed.push({
      id: `c-${c.sale.id}-${c.at.getTime()}`,
      kind: c.kind === 'fixed' ? 'sale-fixed' : 'sale-cancelled',
      at: c.at,
      byId: c.byId,
      open: false,
      detail: `${formatKobo(saleTotalOf(c.sale))} sale`,
      targetId: c.sale.id,
    });
  }
  // Counts: one entry per person per day.
  const groups = new Map<string, StaffCount[]>();
  for (const c of data.staffCounts) {
    const waiting = c.status === 'waiting';
    if (c.at < from && !waiting) continue;
    const key = `${c.byId}|${startOfDay(c.at).getTime()}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  for (const [key, counts] of groups) {
    const waiting = counts.filter((c) => c.status === 'waiting').length;
    feed.push({
      id: `n-${key}`,
      kind: 'count',
      at: new Date(Math.max(...counts.map((c) => c.at.getTime()))),
      byId: counts[0].byId,
      open: waiting > 0,
      detail: `${counts.length} ${counts.length === 1 ? 'item' : 'items'}${waiting ? `, ${waiting} waiting for you` : ', all checked'}`,
    });
  }
  return feed.sort((a, b) => b.at.getTime() - a.at.getTime());
}

/** How many notifications are new since the owner last looked, for the dot on the bell. */
export const newAlertCount = (data: ShopData, now: Date) =>
  ownerFeed(data, daysAgo(now, 7)).filter((e) => !data.alertsSeenAt || e.at > data.alertsSeenAt).length;
