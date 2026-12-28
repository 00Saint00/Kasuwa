/**
 * Stock worked out from history, not kept as a number.
 *
 * Several phones sell from the same shop. If each phone kept "pieces left" and sent it up, the last phone
 * to sync would wipe out the others' sales. Instead every phone keeps the events (stock arrived, sold,
 * counted and found different, buying price corrected) and replays them in time order. Every phone with
 * the same events gets the same answer, whatever order they arrived in.
 */
import type { Kobo } from './money.ts';
import { weightedAverageCost } from './stock.ts';

export type StockEvent =
  /** Stock arrived (Add stock). Sets the buying price by weighted average. */
  | { at: Date; itemId: string; kind: 'in'; pieces: number; totalCost: Kobo }
  /** Sold. Only sales that still count: not cancelled, with their lines as they are now. `ref` names the sale line. */
  | { at: Date; itemId: string; kind: 'out'; pieces: number; ref?: string }
  /** A count the owner accepted: the records move by what was found (counted − recorded). */
  | { at: Date; itemId: string; kind: 'adjust'; delta: number; ref?: string }
  /** The owner corrected the buying price by hand (Edit product). */
  | { at: Date; itemId: string; kind: 'cost'; cost: Kobo };

export type StockState = {
  /** Can go below 0 when sales were recorded before the stock was added. */
  pieces: number;
  avgCost: Kobo;
  lastCost: Kobo;
};

export const EMPTY_STOCK: StockState = { pieces: 0, avgCost: 0, lastCost: 0 };

/** Same moment: stock in first, so a delivery and a sale at the same second never dips below zero. */
const ORDER: Record<StockEvent['kind'], number> = { in: 0, cost: 1, adjust: 2, out: 3 };

/** Apply one event to an item's stock. */
export function applyStockEvent(state: StockState, e: StockEvent): StockState {
  switch (e.kind) {
    case 'in':
      if (e.pieces <= 0) return state;
      return {
        pieces: state.pieces + e.pieces,
        avgCost: weightedAverageCost(state, { pieces: e.pieces, totalCost: e.totalCost }),
        lastCost: Math.round(e.totalCost / e.pieces),
      };
    case 'out':
      return { ...state, pieces: state.pieces - e.pieces };
    case 'adjust':
      return { ...state, pieces: state.pieces + e.delta };
    case 'cost':
      return { ...state, avgCost: e.cost, lastCost: e.cost };
  }
}

/**
 * Replays events in time order and returns each item's stock now. `start` is for items that began with
 * stock outside the history (the demo shop's sample data); real shops start everything at zero.
 * Pass `costs` to collect the buying price at the moment of each sale line and count (by its `ref`), for profit.
 */
export function replayStock(
  events: StockEvent[],
  start: Record<string, StockState> = {},
  costs?: Record<string, Kobo>,
): Record<string, StockState> {
  const sorted = [...events].sort((a, b) => a.at.getTime() - b.at.getTime() || ORDER[a.kind] - ORDER[b.kind]);
  const out: Record<string, StockState> = { ...start };
  for (const e of sorted) {
    const before = out[e.itemId] ?? EMPTY_STOCK;
    if (costs && (e.kind === 'out' || e.kind === 'adjust') && e.ref) costs[e.ref] = before.avgCost;
    out[e.itemId] = applyStockEvent(before, e);
  }
  return out;
}

/** The buying price of one piece at a moment, for a sale's profit. Events after `at` don't count. */
export function costAt(events: StockEvent[], itemId: string, at: Date, start?: StockState): Kobo {
  // Sales before it count too: they change how much old stock a new delivery is averaged with.
  const before = events.filter((e) => e.itemId === itemId && e.at.getTime() <= at.getTime());
  return replayStock(before, start ? { [itemId]: start } : {})[itemId]?.avgCost ?? start?.avgCost ?? 0;
}
