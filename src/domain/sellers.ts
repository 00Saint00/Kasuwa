/**
 * Best and slow sellers (screen 19): what sold most, what sold least, which families bring the money in, and
 * stock sitting on the shelf not selling — with the money tied up in it at the buying price.
 * Voided sales are left out. Pay later sales count: the goods left the shop.
 */
import { sum, type Kobo } from './money.ts';
import { lineTotal, type PackSale } from './sale.ts';

/** No sale in this many days = "Not selling". The Stock tab filter uses the same number. */
export const NOT_SELLING_DAYS = 21;

/** Fewer days of sales than this and the rankings don't mean much yet ("Check back in a week"). */
export const DAYS_BEFORE_RANKINGS = 7;

export const SELLER_SORTS = ['most-sold', 'least-sold', 'most-money', 'most-profit'] as const;
export type SellerSort = (typeof SELLER_SORTS)[number];

export type SoldLine = { itemId: string; qty: number; unitPrice: Kobo; unitCost: Kobo; pack?: PackSale };

export type ItemRanking = {
  itemId: string;
  /** Pieces sold in the period. */
  qty: number;
  /** Money made from it. */
  value: Kobo;
  /** Money made − what those pieces cost to buy (the buying price saved on each sale line). */
  profit: Kobo;
  /** 1 = best by the chosen sort. */
  rank: number;
};

/**
 * Every item in `itemIds` ranked — items that sold nothing are included (0 sold), so "Least sold" shows them.
 * Ties keep a steady order: by money made, then by item id.
 */
export function rankItems(lines: readonly SoldLine[], itemIds: readonly string[], sort: SellerSort): ItemRanking[] {
  const totals = new Map<string, { qty: number; value: Kobo; profit: Kobo }>(itemIds.map((id) => [id, { qty: 0, value: 0, profit: 0 }]));
  for (const l of lines) {
    const t = totals.get(l.itemId) ?? { qty: 0, value: 0, profit: 0 };
    totals.set(l.itemId, { qty: t.qty + l.qty, value: t.value + lineTotal(l), profit: t.profit + lineTotal(l) - l.qty * l.unitCost });
  }
  const key: Record<SellerSort, (r: { qty: number; value: Kobo; profit: Kobo }) => number> = {
    'most-sold': (r) => -r.qty,
    'least-sold': (r) => r.qty,
    'most-money': (r) => -r.value,
    'most-profit': (r) => -r.profit,
  };
  return [...totals]
    .map(([itemId, t]) => ({ itemId, ...t }))
    .sort((a, b) => key[sort](a) - key[sort](b) || b.value - a.value || a.itemId.localeCompare(b.itemId))
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

export type FamilyShare = { familyId: string; value: Kobo; qty: number; percent: number };

/** "Indomie ₦31,200 58%". Whole percents that add up to 100. Families that sold nothing are left out. */
export function familyShares(rankings: readonly ItemRanking[], familyOf: (itemId: string) => string): FamilyShare[] {
  const byFamily = new Map<string, { value: Kobo; qty: number }>();
  for (const r of rankings) {
    if (r.value <= 0) continue;
    const f = familyOf(r.itemId);
    const t = byFamily.get(f) ?? { value: 0, qty: 0 };
    byFamily.set(f, { value: t.value + r.value, qty: t.qty + r.qty });
  }
  const rows = [...byFamily].map(([familyId, t]) => ({ familyId, ...t })).sort((a, b) => b.value - a.value);
  const total = sum(rows.map((r) => r.value));
  const exact = rows.map((r) => (total ? (r.value / total) * 100 : 0));
  const percents = exact.map(Math.floor);
  let left = total ? 100 - sum(percents) : 0;
  for (const i of exact.map((e, i) => ({ i, rem: e - Math.floor(e) })).sort((a, b) => b.rem - a.rem).map((x) => x.i)) {
    if (left <= 0) break;
    percents[i] += 1;
    left -= 1;
  }
  return rows.map((r, i) => ({ ...r, percent: percents[i] }));
}

export type NotSellingItem = {
  itemId: string;
  pieces: number;
  /** Money tied up on the shelf: pieces × buying price. */
  tiedUp: Kobo;
  /** Days since it last sold, or null if it has never sold. */
  daysSinceSale: number | null;
};

/**
 * Items with stock on the shelf and no sale for NOT_SELLING_DAYS (or never sold), most money tied up first.
 * Products added recently aren't called slow before they have had the chance to sell.
 */
export function notSelling(
  items: readonly { id: string; pieces: number; avgCost: Kobo; addedAt?: Date }[],
  lastSold: ReadonlyMap<string, Date>,
  now: Date,
  days = NOT_SELLING_DAYS,
): NotSellingItem[] {
  const dayMs = 86_400_000;
  const since = (d: Date) => Math.floor((now.getTime() - d.getTime()) / dayMs);
  return items
    .filter((i) => i.pieces > 0)
    .map((i) => {
      const last = lastSold.get(i.id);
      return { item: i, daysSinceSale: last ? since(last) : null };
    })
    .filter(({ item, daysSinceSale }) =>
      daysSinceSale === null ? !item.addedAt || since(item.addedAt) >= days : daysSinceSale >= days,
    )
    .map(({ item, daysSinceSale }) => ({ itemId: item.id, pieces: item.pieces, tiedUp: item.pieces * item.avgCost, daysSinceSale }))
    .sort((a, b) => b.tiedUp - a.tiedUp);
}
