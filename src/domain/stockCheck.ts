/**
 * Stock check: count the shelf, compare with the records, give a reason for each difference.
 * Differences are valued at the BUYING price — that's what the shop actually lost (or found).
 */
import { sum, type Kobo } from './money.ts';

export const DIFFERENCE_REASONS = ['damaged', 'expired', 'missing', 'wrong-count'] as const;
export type DifferenceReason = (typeof DIFFERENCE_REASONS)[number];

export type CountRow = {
  itemId: string;
  /** "Records say 32 pieces". */
  recorded: number;
  /** What was counted, or null if not counted yet. */
  counted: number | null;
  unitCost: Kobo;
  reason?: DifferenceReason | null;
};

export type RowResult = {
  itemId: string;
  kind: 'not-counted' | 'matches' | 'missing' | 'extra';
  /** counted − recorded: −3 = 3 missing, +2 = 2 extra. */
  difference: number;
  /** Always positive: value of the pieces missing or extra. */
  value: Kobo;
  needsReason: boolean;
};

export function checkRow(row: CountRow): RowResult {
  if (row.counted === null) return { itemId: row.itemId, kind: 'not-counted', difference: 0, value: 0, needsReason: false };
  const difference = row.counted - row.recorded;
  const kind = difference === 0 ? 'matches' : difference < 0 ? 'missing' : 'extra';
  return {
    itemId: row.itemId,
    kind,
    difference,
    value: Math.abs(difference) * row.unitCost,
    needsReason: difference !== 0 && !row.reason,
  };
}

export type StockCheckSummary = {
  counted: number;
  total: number;
  /** "12 of 40 items counted · 30%" — rounded down so it only says 100% when truly done. */
  percent: number;
  /** "Differences found: 2 items · ₦1,100". */
  itemsWithDifferences: number;
  missingValue: Kobo;
  extraValue: Kobo;
  /** All counted and every difference has a reason → "Save and finish" is allowed. */
  canFinish: boolean;
  rows: RowResult[];
};

export function summariseStockCheck(rows: readonly CountRow[]): StockCheckSummary {
  const results = rows.map(checkRow);
  const counted = results.filter((r) => r.kind !== 'not-counted').length;
  const diffs = results.filter((r) => r.kind === 'missing' || r.kind === 'extra');
  return {
    counted,
    total: rows.length,
    percent: rows.length === 0 ? 0 : Math.floor((counted / rows.length) * 100),
    itemsWithDifferences: diffs.length,
    missingValue: sum(results.filter((r) => r.kind === 'missing').map((r) => r.value)),
    extraValue: sum(results.filter((r) => r.kind === 'extra').map((r) => r.value)),
    canFinish: rows.length > 0 && counted === rows.length && results.every((r) => !r.needsReason),
    rows: results,
  };
}

/** The stock adjustment saved for one row: the records become what was counted. */
export function adjustmentFor(row: CountRow): { itemId: string; qty: number; reason: DifferenceReason } | null {
  const r = checkRow(row);
  if (r.kind !== 'missing' && r.kind !== 'extra') return null;
  if (!row.reason) throw new Error(`A reason is needed for ${row.itemId} before saving`);
  return { itemId: row.itemId, qty: r.difference, reason: row.reason };
}
