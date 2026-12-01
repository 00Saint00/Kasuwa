/**
 * Figures for screens, worked out from shop data with the tested rules in src/domain.
 * Pure functions: same data in, same figures out.
 */
import {
  moneySpent,
  paymentBreakdown,
  profitSummary,
  stockLevel,
  stockOnShelfWorth,
  sum,
  type Kobo,
  type Payment,
  type SaleChange,
  type StockLevel,
} from '@/domain';
import { formatKobo } from '@/lib/naira';
import { daysAgo, periodStart, type Period } from '@/lib/time';

import type { Item, Sale, ShopData } from './types';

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
