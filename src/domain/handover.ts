/**
 * End of day is a CASH HANDOVER, never a sales target. Selling nothing is "No sales today" (grey),
 * not a problem. Staff are never ranked by what they sold.
 */
import { sum, type Kobo } from './money.ts';
import type { MoneyInMethod } from './sale.ts';

/* ---------- Salesperson: End of day (screen 31) ---------- */

export type MyDayCheck = {
  status: 'no-sales' | 'matches' | 'less' | 'more';
  /** Handed over minus sales; negative = less than your sales. */
  difference: Kobo;
  cash: { sold: Kobo; handedOver: Kobo; matches: boolean };
  transfer: { sold: Kobo; received: Kobo; matches: boolean };
  /** POS money goes straight to the shop's account, so nothing is handed over for it. */
  pos: Kobo;
  /** Sold on Pay later: the customer owes it, so it is not in the drawer. */
  payLater: Kobo;
  /** Money customers paid today for earlier Pay later sales (already inside cash and transfer above). */
  collected: Kobo;
};

/** Money taken in for earlier Pay later sales, by how it was paid. */
export type Collected = Partial<Record<MoneyInMethod, Kobo>>;

/**
 * Live line under the salesperson's fields: "Matches your sales" or "₦500 less than your sales".
 * Cash is counted notes and coins; transfers are what reached the shop's account.
 * Pay later is never expected in the drawer. Money collected for an earlier Pay later sale is.
 */
export function checkMyDay(
  soldBy: Record<MoneyInMethod, Kobo> & { later?: Kobo },
  handed: { cash: Kobo; transfer: Kobo },
  collectedBy: Collected = {},
): MyDayCheck {
  const expectCash = soldBy.cash + (collectedBy.cash ?? 0);
  const expectTransfer = soldBy.transfer + (collectedBy.transfer ?? 0);
  const payLater = soldBy.later ?? 0;
  const collected = (collectedBy.cash ?? 0) + (collectedBy.transfer ?? 0) + (collectedBy.pos ?? 0);
  const cash = { sold: expectCash, handedOver: handed.cash, matches: expectCash === handed.cash };
  const transfer = { sold: expectTransfer, received: handed.transfer, matches: expectTransfer === handed.transfer };
  const difference = handed.cash + handed.transfer - (expectCash + expectTransfer);
  const nothingSold = soldBy.cash + soldBy.transfer + soldBy.pos + payLater + collected === 0;

  let status: MyDayCheck['status'];
  if (nothingSold && difference === 0) status = 'no-sales';
  else if (difference === 0 && cash.matches && transfer.matches) status = 'matches';
  else if (difference < 0) status = 'less';
  else if (difference > 0) status = 'more';
  // Totals agree but cash and transfer are swapped (e.g. a customer said transfer, paid cash): flag as "less"
  // on the short side so the owner looks, rather than silently calling it a match.
  else status = cash.handedOver < cash.sold ? 'less' : 'more';

  return { status, difference, cash, transfer, pos: soldBy.pos + (collectedBy.pos ?? 0), payLater, collected };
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
  /** What all of it comes to at the owner's prices, when that isn't pieces × price (sold by the carton). */
  listTotal?: Kobo;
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
  /** Sold on Pay later: customers owe it, so it isn't expected today and isn't missing. */
  payLater: Kobo;
  /** Collected today for earlier Pay later sales: expected on top of today's sales. */
  collected: Kobo;
  /** "₦4,500 unaccounted for". 0 when nothing is missing. */
  moneyMissing: Kobo;
  /** More came in than expected (e.g. a sale recorded for stock not yet entered). */
  over: Kobo;
  /** "Which product?" — items that left the shelf without being recorded as sold. */
  itemsNotRecorded: { itemId: string; pieces: number; value: Kobo }[];
};

/**
 * Three inputs, one check: expected vs recorded vs handed over.
 * moneyMissing = expected − price changes − Pay later + collected − handed over (never below 0).
 */
export function checkHandover(input: {
  movements: readonly ItemMovement[];
  recorded: Kobo;
  priceChanges: Kobo;
  handedOver: Record<MoneyInMethod, Kobo>;
  payLater?: Kobo;
  collected?: Kobo;
}): HandoverCheck {
  const { movements, recorded, priceChanges, payLater = 0, collected = 0 } = input;
  const expected = sum(movements.map((m) => m.listTotal ?? m.leftShelf * m.listPrice));
  const handedOver = input.handedOver.cash + input.handedOver.transfer + input.handedOver.pos;

  const shouldHave = expected - priceChanges - payLater + collected;
  const moneyMissing = Math.max(shouldHave - handedOver, 0);
  const over = Math.max(handedOver - shouldHave, 0);

  const itemsNotRecorded = movements
    .filter((m) => m.leftShelf > m.sold)
    .map((m) => ({ itemId: m.itemId, pieces: m.leftShelf - m.sold, value: (m.leftShelf - m.sold) * m.listPrice }));

  let status: HandoverCheck['status'];
  if (expected === 0 && recorded === 0 && handedOver === 0 && collected === 0) status = 'no-sales';
  else if (moneyMissing > 0) status = 'money-missing';
  else if (over > 0) status = 'over';
  else status = 'matches';

  return { status, expected, priceChanges, recorded, handedOver, payLater, collected, moneyMissing, over, itemsNotRecorded };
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
