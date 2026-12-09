/**
 * Counts from anyone in the shop, for the owner to review.
 *
 * Each count keeps what the records said AT THE MOMENT it was counted. Sales carry on while people count, so a
 * count is compared with the records at that moment, never with the records later. When the owner accepts,
 * stock moves by the DIFFERENCE (counted − records then), so sales made after the count are never wiped out.
 *
 * Staff count blind: they never see the records, other people's counts or whether theirs matched.
 * They can change their own count during the day; it locks when they send their end of day, or at midnight.
 */

export type CountEntry = {
  byId: string;
  at: Date;
  counted: number;
  /** What the records said when this count was made. */
  recorded: number;
};

/** counted − records then: −2 = 2 fewer than the records, +3 = 3 more. */
export const countDifference = (c: Pick<CountEntry, 'counted' | 'recorded'>) => c.counted - c.recorded;

export type CountReviewKind =
  /** Every count matches the records. Nothing to change. */
  | 'matches'
  /** Every count says the same number fewer than the records. */
  | 'missing'
  /** Every count says the same number more than the records. */
  | 'extra'
  /** The counts don't agree with each other: count again before changing anything. */
  | 'disagree';

export type CountReview = {
  kind: CountReviewKind;
  /** The agreed difference when the counts agree (0 for matches). Null when they disagree. */
  difference: number | null;
  /** How many counts back it up: 2 people saying "2 fewer" is stronger than 1. */
  counts: number;
};

/** What the counts of one item say, taken together. */
export function reviewCounts(counts: readonly Pick<CountEntry, 'counted' | 'recorded'>[]): CountReview {
  if (counts.length === 0) throw new Error('reviewCounts needs at least one count');
  const diffs = counts.map(countDifference);
  const agreed = diffs.every((d) => d === diffs[0]);
  if (!agreed) return { kind: 'disagree', difference: null, counts: counts.length };
  const d = diffs[0];
  return { kind: d === 0 ? 'matches' : d < 0 ? 'missing' : 'extra', difference: d, counts: counts.length };
}

/** The records after accepting a count: today's records moved by that count's difference. */
export const piecesAfterAccepting = (currentPieces: number, chosen: Pick<CountEntry, 'counted' | 'recorded'>) =>
  currentPieces + countDifference(chosen);

/**
 * A salesperson's count is locked once they have sent an end of day after counting, or once the day is over.
 * Until then they can change it as often as they like.
 */
export function isCountLocked(count: Pick<CountEntry, 'at'>, handoversSentAt: readonly Date[], now: Date): boolean {
  const sameDay =
    count.at.getFullYear() === now.getFullYear() && count.at.getMonth() === now.getMonth() && count.at.getDate() === now.getDate();
  if (!sameDay) return true;
  return handoversSentAt.some((h) => h >= count.at);
}

/** Minutes either side of a count where a sale might have been rung up late or early. */
export const AROUND_COUNT_MINUTES = 10;

/**
 * Pieces sold close to the moment of counting. A sale rung up a few minutes late can make a count look wrong,
 * so the owner is told to check before accepting.
 */
export function soldAroundCount(
  countAt: Date,
  sales: readonly { at: Date; qty: number }[],
  minutes = AROUND_COUNT_MINUTES,
): number {
  const window = minutes * 60_000;
  return sales.filter((s) => Math.abs(s.at.getTime() - countAt.getTime()) <= window).reduce((t, s) => t + s.qty, 0);
}

/** Pieces sold after the count: shown to the owner so she can see sales were taken into account. */
export const soldSince = (countAt: Date, sales: readonly { at: Date; qty: number }[]) =>
  sales.filter((s) => s.at > countAt).reduce((t, s) => t + s.qty, 0);
