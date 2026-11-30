/**
 * End of day is a CASH HANDOVER, never a sales target. Selling nothing is "No sales today" (grey),
 * not a problem. Staff are never ranked by what they sold.
 */
import { sum, type Kobo } from './money.ts';
import type { PaymentMethod } from './sale.ts';

/* ---------- Salesperson: End of day (screen 31) ---------- */

export type MyDayCheck = {
  status: 'no-sales' | 'matches' | 'less' | 'more';
  /** Handed over minus sales; negative = less than your sales. */
  difference: Kobo;
  cash: { sold: Kobo; handedOver: Kobo; matches: boolean };
  transfer: { sold: Kobo; received: Kobo; matches: boolean };
  /** POS money goes straight to the shop's account, so nothing is handed over for it. */
  pos: Kobo;
};

/**
 * Live line under the salesperson's fields: "Matches your sales" or "₦500 less than your sales".
 * Cash is counted notes and coins; transfers are what reached the shop's account.
 */
export function checkMyDay(
  soldBy: Record<PaymentMethod, Kobo>,
  handed: { cash: Kobo; transfer: Kobo },
): MyDayCheck {
  const cash = { sold: soldBy.cash, handedOver: handed.cash, matches: soldBy.cash === handed.cash };
  const transfer = { sold: soldBy.transfer, received: handed.transfer, matches: soldBy.transfer === handed.transfer };
  const difference = handed.cash + handed.transfer - (soldBy.cash + soldBy.transfer);
  const nothingSold = soldBy.cash + soldBy.transfer + soldBy.pos === 0;

  let status: MyDayCheck['status'];
  if (nothingSold && difference === 0) status = 'no-sales';
  else if (difference === 0 && cash.matches && transfer.matches) status = 'matches';
  else if (difference < 0) status = 'less';
  else if (difference > 0) status = 'more';
  // Totals agree but cash and transfer are swapped (e.g. a customer said transfer, paid cash): flag as "less"
  // on the short side so the owner looks, rather than silently calling it a match.
  else status = cash.handedOver < cash.sold ? 'less' : 'more';

  return { status, difference, cash, transfer, pos: soldBy.pos };
}

/* ---------- Owner: Handover check (screens 23–24) ---------- */

export type ItemMovement = {
  itemId: string;
  /** Pieces that left the shelf during the day (from stock records / closing count). */
  leftShelf: number;
  /** Pieces recorded as sold. */
  sold: number;
  /** Owner's selling price. */
  listPrice: Kobo;
};

export type HandoverCheck = {
  status: 'no-sales' | 'matches' | 'money-missing' | 'over';
  /** What the day should have brought in: stock that left the shelf × your prices. */
  expected: Kobo;
  /** Price changes the staff recorded with a reason — explained, so not counted as missing. */
  priceChanges: Kobo;
  /** Sales recorded in the app. */
  recorded: Kobo;
  /** Cash handed over + transfers received + POS. */
  handedOver: Kobo;
  /** "₦4,500 unaccounted for". 0 when nothing is missing. */
  moneyMissing: Kobo;
  /** More came in than expected (e.g. a sale recorded for stock not yet entered). */
  over: Kobo;
  /** "Which product?" — items that left the shelf without being recorded as sold. */
  itemsNotRecorded: { itemId: string; pieces: number; value: Kobo }[];
};

/**
 * Three inputs, one check: expected vs recorded vs handed over.
 * moneyMissing = expected − price changes − handed over (never below 0).
 */
export function checkHandover(input: {
  movements: readonly ItemMovement[];
  recorded: Kobo;
  priceChanges: Kobo;
  handedOver: Record<PaymentMethod, Kobo>;
}): HandoverCheck {
  const { movements, recorded, priceChanges } = input;
  const expected = sum(movements.map((m) => m.leftShelf * m.listPrice));
  const handedOver = input.handedOver.cash + input.handedOver.transfer + input.handedOver.pos;

  const shouldHave = expected - priceChanges;
  const moneyMissing = Math.max(shouldHave - handedOver, 0);
  const over = Math.max(handedOver - shouldHave, 0);

  const itemsNotRecorded = movements
    .filter((m) => m.leftShelf > m.sold)
    .map((m) => ({ itemId: m.itemId, pieces: m.leftShelf - m.sold, value: (m.leftShelf - m.sold) * m.listPrice }));

  let status: HandoverCheck['status'];
  if (expected === 0 && recorded === 0 && handedOver === 0) status = 'no-sales';
  else if (moneyMissing > 0) status = 'money-missing';
  else if (over > 0) status = 'over';
  else status = 'matches';

  return { status, expected, priceChanges, recorded, handedOver, moneyMissing, over, itemsNotRecorded };
}

/* ---------- Staff month (screen 25) ---------- */

/** "Days with money missing: 2 · Money gap ₦7,000". Days with no sales are neither good nor bad. */
export function staffMonth(days: readonly Pick<HandoverCheck, 'status' | 'moneyMissing'>[]) {
  const missingDays = days.filter((d) => d.status === 'money-missing');
  return {
    daysWithMoneyMissing: missingDays.length,
    moneyGap: sum(missingDays.map((d) => d.moneyMissing)),
    daysMatched: days.filter((d) => d.status === 'matches').length,
    daysNoSales: days.filter((d) => d.status === 'no-sales').length,
  };
}
