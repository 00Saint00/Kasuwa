/**
 * Figures for screens, worked out from shop data with the tested rules in src/domain.
 * Pure functions: same data in, same figures out.
 */
import {
  checkHandover,
  checkMyDay,
  moneySpent,
  soldByMethod,
  staffMonth,
  paymentBreakdown,
  profitSummary,
  stockLevel,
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

import type { Handover, Item, Sale, ShopData } from './types';

export const itemTitle = (data: ShopData, item: Item) => {
  const family = data.families.find((f) => f.id === item.familyId)?.name ?? '';
  return `${family} ${item.name}`.trim();
};

export const findItem = (data: ShopData, id: string) => data.items.find((i) => i.id === id);

export const personName = (data: ShopData, id: string) => data.people.find((p) => p.id === id)?.name ?? 'Someone';

export const salesBetween = (data: ShopData, from: Date, to?: Date) =>
  data.sales.filter((s) => s.at >= from && (!to || s.at < to));

export const keptSales = (sales: readonly Sale[]) => sales.filter((s) => !s.voided);

export type HomeFigures = {
  moneyMade: Kobo;
  profit: Kobo;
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
  return {
    moneyMade: summary.moneyMade,
    profit: summary.profit,
    shopExpenses: summary.shopExpenses,
    moneySpent: moneySpent(data.batches.filter((b) => b.at >= from)),
    stockWorth: stockOnShelfWorth(data.items),
    salesCount: summary.salesCount,
  };
}

/** Money spent on all stock ever added (Stock tab summary). */
export const allMoneySpent = (data: ShopData) => moneySpent(data.batches);

export const levelOf = (item: Item): StockLevel => stockLevel(item.pieces, item.lowStockLevel);

/** Pieces of an item sold since `from` (voided sales left out). */
export function piecesSold(data: ShopData, itemId: string, from: Date): number {
  return sum(
    keptSales(salesBetween(data, from)).flatMap((s) => s.lines.filter((l) => l.itemId === itemId).map((l) => l.qty)),
  );
}

/** Items with stock on the shelf that haven't sold in 14 days. */
export function notSellingIds(data: ShopData, now: Date): Set<string> {
  const from = daysAgo(now, 14);
  return new Set(data.items.filter((i) => i.pieces > 0 && piecesSold(data, i.id, from) === 0).map((i) => i.id));
}

export type TopSeller = { item: Item; qty: number; value: Kobo };

export function topSellers(data: ShopData, from: Date, limit = 3): TopSeller[] {
  const totals = new Map<string, { qty: number; value: Kobo }>();
  for (const s of keptSales(salesBetween(data, from))) {
    for (const l of s.lines) {
      const t = totals.get(l.itemId) ?? { qty: 0, value: 0 };
      totals.set(l.itemId, { qty: t.qty + l.qty, value: t.value + l.qty * l.unitPrice });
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
      return `${item ? itemTitle(data, item) : 'Item'} ×${l.qty}`;
    })
    .join(', ');
}

export const saleTotalOf = (sale: Sale): Kobo => sum(sale.lines.map((l) => l.qty * l.unitPrice));

const METHOD_LABEL = { cash: 'Cash', transfer: 'Transfer', pos: 'POS' } as const;

/** "Cash", "Cash + Transfer". */
export const paymentText = (sale: Sale) => sale.payments.map((p) => METHOD_LABEL[p.method]).join(' + ');

export const methodLabel = (m: keyof typeof METHOD_LABEL) => METHOD_LABEL[m];

export const hasPriceChange = (sale: Sale) => sale.lines.some((l) => l.unitPrice !== l.listPrice);

export function periodPayments(data: ShopData, period: Period, now: Date) {
  return paymentBreakdown(salesBetween(data, periodStart(period, now)));
}

/** The 3 items most often sold in the last 7 days — the quick chips on Record sale. */
export function frequentItems(data: ShopData, now: Date): Item[] {
  return topSellers(data, daysAgo(now, 7), 3).map((t) => t.item);
}

export const wasEdited = (sale: Sale) => (sale.edits?.length ?? 0) > 0;

/** Sales a salesperson has asked the owner to void, newest first. */
export const voidRequests = (data: ShopData) =>
  data.sales.filter((s) => s.voidRequest && !s.voided).sort((a, b) => b.voidRequest!.at.getTime() - a.voidRequest!.at.getTime());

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
      return `${name(change.itemId)}: ${change.from} → ${change.to}`;
    case 'removed':
      return `${name(change.itemId)}: removed (${change.qty})`;
    case 'price':
      return `${name(change.itemId)}: ${formatKobo(change.from)} → ${formatKobo(change.to)} each`;
    case 'payment':
      return `Paid ${paid(change.from)} → ${paid(change.to)}`;
    case 'total':
      return `Total ${formatKobo(change.from)} → ${formatKobo(change.to)}`;
  }
}

/* ---------- End of day and handovers ---------- */

const covers = (h: Handover, sale: Sale) => sale.staffId === h.staffId && sale.at >= h.from && sale.at <= h.at;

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
      byItem.set(l.itemId, { qty: row.qty + l.qty, value: row.value + l.qty * l.unitPrice });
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
  const movements = lines.map((l) => ({ itemId: l.itemId, leftShelf: l.qty, sold: l.qty, listPrice: l.listPrice }));
  const expected = sum(lines.map((l) => l.qty * l.listPrice));
  const recorded = sum(kept.map(saleTotalOf));
  return {
    handover: h,
    sales,
    sold,
    mine: checkMyDay(sold, { cash: h.cash, transfer: h.transfer }),
    check: checkHandover({
      movements,
      recorded,
      priceChanges: expected - recorded,
      handedOver: { cash: h.cash, transfer: h.transfer, pos: sold.pos },
    }),
    priceChangeCount: lines.filter((l) => l.unitPrice !== l.listPrice).length,
    editedCount: sales.filter(wasEdited).length,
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
  const monthSales = keptSales(data.sales.filter((s) => s.staffId === staffId && s.at >= periodStart('month', now)));
  const lines = monthSales.flatMap((s) => s.lines);
  return {
    days,
    ...staffMonth(checked.map((d) => ({ status: d.status === 'not-sent' ? 'matches' : d.status, moneyMissing: d.moneyMissing }))),
    total: sum(monthSales.map(saleTotalOf)),
    sellingDays: days.filter((d) => d.sales > 0).length,
    discounts: sum(lines.filter((l) => l.unitPrice < l.listPrice).map((l) => (l.listPrice - l.unitPrice) * l.qty)),
    edited: monthSales.filter(wasEdited).length,
  };
}

/** "₦4,500 missing" / "Money matched" / "No sales" for one handover check. */
export function handoverLine(check: Pick<HandoverCheck, 'status' | 'moneyMissing' | 'over'>) {
  if (check.status === 'money-missing') return `${formatKobo(check.moneyMissing)} missing`;
  if (check.status === 'over') return `${formatKobo(check.over)} more than the sales`;
  if (check.status === 'no-sales') return 'No sales';
  return 'Money matched';
}
