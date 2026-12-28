/**
 * Turns the shop's records into stock events and works out every item's stock from them
 * (see src/domain/stockHistory.ts for why stock is never kept as a number).
 */
import { EMPTY_STOCK, replayStock, type Kobo, type StockEvent, type StockState } from '@/domain';

import type { ShopData } from './types';

/** Every record that moves stock or the buying price. */
export function stockEvents(d: ShopData): StockEvent[] {
  const events: StockEvent[] = [];
  for (const b of d.batches) events.push({ at: b.at, itemId: b.itemId, kind: 'in', pieces: b.pieces, totalCost: b.totalCost });
  // A cancelled sale puts its pieces back simply by not counting; a fixed sale counts with its lines as they are now.
  for (const s of d.sales) {
    if (s.voided) continue;
    s.lines.forEach((l, n) => events.push({ at: s.at, itemId: l.itemId, kind: 'out', pieces: l.qty, ref: `${s.id}#${n}` }));
  }
  // Counts the owner accepted move stock by what was found. Ignored ones are kept, but change nothing.
  for (const c of d.stockChecks) {
    for (const r of c.rows) {
      if (r.decision === 'ignored' || r.counted === r.recorded) continue;
      events.push({ at: c.at, itemId: r.itemId, kind: 'adjust', delta: r.counted - r.recorded, ref: `${c.id}#${r.itemId}` });
    }
  }
  for (const f of d.costFixes ?? []) events.push({ at: f.at, itemId: f.itemId, kind: 'cost', cost: f.cost });
  return events;
}

/**
 * The shop with every item's pieces, average and last buying price worked out from its history, and the buying
 * price filled in on sale lines and stock checks that came from Supabase without one (it is never sent: the owner's phone works it out).
 */
export function withStock(d: ShopData): ShopData {
  const costs: Record<string, Kobo> = {};
  const now = replayStock(stockEvents(d), d.opening ?? {}, costs);
  let items = d.items.map((i) => ({ ...i, ...(now[i.id] ?? EMPTY_STOCK) }));

  // A staff phone can't see every delivery: it starts from Supabase's totals and adds what it did itself since.
  if (d.serverStock) {
    const { at, pieces } = d.serverStock;
    const since = replayStock(stockEvents(d).filter((e) => e.at.getTime() > at.getTime()));
    items = items.map((i) => ({ ...i, pieces: (pieces[i.id] ?? 0) + (since[i.id]?.pieces ?? 0) }));
  }

  const sales = d.sales.map((s) =>
    s.lines.some((l) => l.unitCost === undefined)
      ? { ...s, lines: s.lines.map((l, n) => (l.unitCost === undefined ? { ...l, unitCost: costs[`${s.id}#${n}`] ?? 0 } : l)) }
      : s,
  );
  const stockChecks = d.stockChecks.map((c) =>
    c.rows.some((r) => r.unitCost === undefined)
      ? { ...c, rows: c.rows.map((r) => (r.unitCost === undefined ? { ...r, unitCost: costs[`${c.id}#${r.itemId}`] ?? 0 } : r)) }
      : c,
  );
  return { ...d, items, sales, stockChecks };
}

/**
 * The sample shop and saves from before this change kept stock as a number. Whatever the history doesn't explain
 * becomes opening stock, once, so nothing on the shelf changes. A new real shop has none.
 */
export function withOpening(d: ShopData): ShopData {
  if (d.opening) return d;
  const fromHistory = replayStock(stockEvents(d));
  const opening: Record<string, StockState> = {};
  for (const i of d.items) {
    const pieces = i.pieces - (fromHistory[i.id]?.pieces ?? 0);
    if (pieces !== 0 || !fromHistory[i.id]) opening[i.id] = { pieces, avgCost: i.avgCost, lastCost: i.lastCost };
  }
  return { ...d, opening };
}
