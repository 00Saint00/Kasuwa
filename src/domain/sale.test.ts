/// <reference types="node" />
// Tests run in Node (`npm test`), so only test files see Node types; app code never does.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { checkHandover } from './handover.ts';
import { naira } from './money.ts';
import { profitSummary } from './profit.ts';
import { checkSaleEdit } from './saleEdit.ts';
import { rankItems } from './sellers.ts';
import {
  checkPayments,
  checkPriceChange,
  discountSummary,
  GROUP_WORD,
  groupSingles,
  lastGroupPrice,
  lineCount,
  lineCountText,
  lineDiscount,
  lineKey,
  lineListTotal,
  linePriceChanged,
  lineTotal,
  ownersPriceFor,
  packName,
  withCount,
  withPrice,
  fillRemaining,
  payAllWith,
  saleTotal,
  shelfWarning,
  soldByMethod,
  type SaleLine,
} from './sale.ts';

describe('sale totals', () => {
  test('Indomie ×3 @₦300 + Coke 50cl ×1 @₦350 = ₦1,250 (screen 16)', () => {
    assert.equal(
      saleTotal([
        { qty: 3, unitPrice: naira(300) },
        { qty: 1, unitPrice: naira(350) },
      ]),
      naira(1_250),
    );
  });
});

describe('split payments', () => {
  const total = naira(4_500);

  test('one method pays the whole sale', () => {
    assert.equal(checkPayments(total, payAllWith(total, 'cash')).ok, true);
  });

  test('₦1,000 cash + ₦3,500 transfer covers ₦4,500 (screen 39)', () => {
    const r = checkPayments(total, [
      { method: 'cash', amount: naira(1_000) },
      { method: 'transfer', amount: naira(3_500) },
    ]);
    assert.equal(r.ok, true);
    assert.equal(r.covered, total);
  });

  test('"₦500 still to cover" blocks Confirm (screen 50)', () => {
    const r = checkPayments(total, [
      { method: 'cash', amount: naira(1_000) },
      { method: 'transfer', amount: naira(3_000) },
    ]);
    assert.equal(r.ok, false);
    assert.equal(r.problem, 'short');
    assert.equal(r.remaining, naira(500));
  });

  test('paying more than the total is not allowed — record what the shop kept', () => {
    const r = checkPayments(total, [{ method: 'cash', amount: naira(5_000) }]);
    assert.equal(r.ok, false);
    assert.equal(r.problem, 'over');
    assert.equal(r.over, naira(500));
  });

  test('empty, zero, duplicated or part-kobo payments are refused', () => {
    assert.equal(checkPayments(total, []).problem, 'empty-payment');
    assert.equal(checkPayments(total, [{ method: 'cash', amount: 0 }]).problem, 'empty-payment');
    assert.equal(checkPayments(0, [{ method: 'cash', amount: 100 }]).problem, 'nothing-to-pay');
    assert.equal(checkPayments(total, [{ method: 'cash', amount: 100.5 }]).problem, 'not-whole-kobo');
    assert.equal(
      checkPayments(total, [
        { method: 'cash', amount: naira(2_000) },
        { method: 'cash', amount: naira(2_500) },
      ]).problem,
      'same-method-twice',
    );
  });

  test('transfer "auto" fills what cash leaves: ₦1,000 cash → ₦3,500 transfer', () => {
    assert.deepEqual(fillRemaining(total, [{ method: 'cash', amount: naira(1_000) }], 'transfer'), [
      { method: 'cash', amount: naira(1_000) },
      { method: 'transfer', amount: naira(3_500) },
    ]);
  });

  test('auto line drops away when cash already covers everything', () => {
    assert.deepEqual(fillRemaining(total, [{ method: 'cash', amount: total }], 'transfer'), [{ method: 'cash', amount: total }]);
  });
});

describe('price changes', () => {
  const base = { listPrice: naira(300), byOwner: false, staffMayChangePrices: true };

  test('a salesperson lowering any amount must give a reason, and the owner sees it (screen 53)', () => {
    const r = checkPriceChange({ ...base, newPrice: naira(290) });
    assert.equal(r.kind, 'lowered');
    assert.equal(r.reasonRequired, true);
    assert.equal(r.flagForOwner, true);
    assert.equal(r.canSave, false);
    assert.equal(r.problem, 'choose-a-reason');
  });

  test('with a reason the lowered price saves', () => {
    const r = checkPriceChange({ ...base, newPrice: naira(250), reason: 'bargained' });
    assert.deepEqual(r, { kind: 'lowered', reasonRequired: true, flagForOwner: true, canSave: true, problem: undefined });
  });

  test('the owner can lower a price without a reason and is not flagged', () => {
    assert.deepEqual(checkPriceChange({ ...base, byOwner: true, newPrice: naira(250) }), {
      kind: 'lowered',
      reasonRequired: false,
      flagForOwner: false,
      canSave: true,
    });
  });

  test('raising a price is fine and not flagged', () => {
    const r = checkPriceChange({ ...base, newPrice: naira(320) });
    assert.equal(r.kind, 'raised');
    assert.equal(r.canSave, true);
  });

  test("the owner's price needs nothing", () => {
    assert.equal(checkPriceChange({ ...base, newPrice: naira(300) }).canSave, true);
  });

  test('staff cannot change prices when the shop has turned it off; owners always can', () => {
    assert.equal(checkPriceChange({ ...base, staffMayChangePrices: false, newPrice: naira(290) }).problem, 'not-allowed');
    assert.equal(
      checkPriceChange({ ...base, staffMayChangePrices: false, byOwner: true, newPrice: naira(290) }).canSave,
      true,
    );
  });

  test('zero or part-kobo prices are refused', () => {
    assert.equal(checkPriceChange({ ...base, newPrice: 0 }).problem, 'not-a-price');
    assert.equal(checkPriceChange({ ...base, newPrice: 290.5 }).problem, 'not-a-price');
  });

  test('"less than your prices" counts only discounts, per piece sold', () => {
    const lines: SaleLine[] = [
      { itemId: 'peak', qty: 2, listPrice: naira(300), unitPrice: naira(250), unitCost: naira(200), priceChangeReason: 'bargained' },
      { itemId: 'indomie', qty: 3, listPrice: naira(360), unitPrice: naira(340), unitCost: naira(265), priceChangeReason: 'regular-customer' },
      { itemId: 'coke', qty: 1, listPrice: naira(350), unitPrice: naira(400), unitCost: naira(250) },
      { itemId: 'milo', qty: 1, listPrice: naira(500), unitPrice: naira(500), unitCost: naira(400) },
    ];
    assert.deepEqual(discountSummary(lines), { changes: 3, lessThanYourPrices: naira(100 + 60) });
  });
});

describe('cart warnings', () => {
  test('"Only 2 left in stock" when the cart asks for 3 (screen 16c)', () => {
    assert.deepEqual(shelfWarning(3, 2), { warn: true, piecesLeft: 2 });
  });

  test('no warning when the shelf has enough', () => {
    assert.equal(shelfWarning(2, 2).warn, false);
  });
});

describe('money by method', () => {
  test('adds each method across sales, splits included', () => {
    assert.deepEqual(
      soldByMethod([
        { payments: payAllWith(naira(950), 'cash') },
        { payments: [{ method: 'cash', amount: naira(1_000) }, { method: 'transfer', amount: naira(3_500) }] },
        { payments: payAllWith(naira(600), 'pos') },
      ]),
      { cash: naira(1_950), transfer: naira(3_500), pos: naira(600), later: 0 },
    );
    assert.deepEqual(soldByMethod([]), { cash: 0, transfer: 0, pos: 0, later: 0 });
  });
});

describe('selling a few together, like 3 for ₦100', () => {
  const pack = { word: GROUP_WORD, size: 3, listPrice: naira(100), price: naira(100) };
  const two = { itemId: 'water', qty: 6, listPrice: 3333, unitPrice: 3333, unitCost: naira(15), pack };
  const single = { itemId: 'water', qty: 1, listPrice: naira(50), unitPrice: naira(50), unitCost: naira(15) };
  const bag = { itemId: 'water', qty: 20, listPrice: naira(20), unitPrice: naira(20), unitCost: naira(15), pack: { word: 'bag', size: 20, listPrice: naira(400), price: naira(400) } };

  test('2 groups are exactly ₦200, not 6 × ₦33.33, and it is not a price change', () => {
    assert.equal(lineTotal(two), naira(200));
    assert.equal(saleTotal([two, single, bag]), naira(650));
    assert.equal(linePriceChanged(two), false);
    assert.deepEqual(discountSummary([two, single, bag]), { changes: 0, lessThanYourPrices: 0 });
    assert.equal(profitSummary([{ lines: [two], payments: [], voided: false }], []).profit, naira(200 - 6 * 15));
  });

  test('groups, singles and whole bags of the same product stay apart in one sale', () => {
    assert.equal(new Set([two, single, bag].map(lineKey)).size, 3);
    assert.deepEqual([lineCountText(two), packName(two.pack), packName(bag.pack)], ['2 groups of 3', 'group of 3', 'bag']);
    const before = { lines: [two, bag], payments: payAllWith(naira(600), 'cash') };
    const check = checkSaleEdit(before, { lines: [withCount(two, 1), bag], payments: payAllWith(naira(500), 'cash') }, 'wrong-quantity');
    assert.equal(check.ok, true);
    assert.deepEqual(check.changes[0], { kind: 'qty', itemId: 'water', packWord: 'group', from: 2, to: 1 });
  });

  test('typed while selling: 7 singles at 3 for ₦100 are 2 groups and 1 single, and the owner sees the discount', () => {
    const item = { sellingPrice: naira(50) };
    const { group, singlesLeft } = groupSingles({ itemId: 'water', qty: 7 }, 3, naira(100), ownersPriceFor(item, 3));
    assert.deepEqual([group.qty, singlesLeft, lineTotal(group)], [6, 1, naira(200)]);
    assert.equal(lineDiscount({ ...group, listPrice: naira(50) }), naira(100));
    assert.equal(groupSingles({ itemId: 'water', qty: 1 }, 3, naira(100), ownersPriceFor(item, 3)).group.qty, 3);
    assert.equal(groupSingles({ itemId: 'water', qty: 1 }, 3, naira(100), ownersPriceFor(item, 3)).singlesLeft, 0);
    // The same offer the owner already set is not a discount.
    assert.equal(ownersPriceFor({ ...item, groupSize: 3, groupPrice: naira(100) }, 3), naira(100));
  });

  test('a cheaper group counts the difference once per group', () => {
    assert.equal(lineDiscount(withPrice(two, naira(90))), naira(20));
  });
});

describe('selling a whole carton', () => {
  // Cost ₦6,000, a piece sells for ₦300, a carton for ₦8,000: three prices that have nothing to do with each other.
  const pack = { word: 'carton', size: 24, listPrice: naira(8000), price: naira(8000) };
  const two = { itemId: 'milo', qty: 48, listPrice: 33333, unitPrice: 33333, unitCost: naira(250), pack };
  const loose = { itemId: 'milo', qty: 3, listPrice: naira(300), unitPrice: naira(300), unitCost: naira(250) };

  test('the money is cartons × the carton price, to the kobo, even when it does not divide into pieces', () => {
    assert.equal(lineTotal(two), naira(16000));
    assert.equal(lineListTotal(two), naira(16000));
    assert.equal(saleTotal([two, loose]), naira(16900));
    assert.equal(linePriceChanged(two), false);
    assert.deepEqual(discountSummary([two, loose]), { changes: 0, lessThanYourPrices: 0 });
  });

  test('a carton sold for less counts the difference once per carton', () => {
    const cheap = withPrice(two, naira(7500));
    assert.equal(lineTotal(cheap), naira(15000));
    assert.equal(lineDiscount(cheap), naira(1000));
    assert.equal(linePriceChanged(cheap), true);
  });

  test('counts in cartons, stock in pieces', () => {
    assert.equal(lineCount(two), 2);
    assert.equal(withCount(two, 3).qty, 72);
    assert.equal(withCount(loose, 5).qty, 5);
    assert.deepEqual([lineCountText(two), lineCountText(withCount(two, 1)), lineCountText(loose)], ['2 cartons', '1 carton', '3']);
  });

  test('profit and best sellers use the carton money', () => {
    const p = profitSummary([{ lines: [two, loose], payments: [], voided: false }], []);
    assert.equal(p.moneyMade, naira(16900));
    assert.equal(p.profit, naira(16900 - 51 * 250));
    const [row] = rankItems([two, loose], ['milo'], 'most-money');
    assert.deepEqual([row.qty, row.value, row.profit], [51, naira(16900), naira(16900 - 51 * 250)]);
  });

  test('fixing a sale keeps cartons and pieces of the same product apart', () => {
    const before = { lines: [two, loose], payments: payAllWith(naira(16900), 'cash') };
    const after = { lines: [withCount(two, 1), loose], payments: payAllWith(naira(8900), 'cash') };
    const check = checkSaleEdit(before, after, 'wrong-quantity');
    assert.equal(check.ok, true);
    assert.deepEqual(check.changes[0], { kind: 'qty', itemId: 'milo', packWord: 'carton', from: 2, to: 1 });
    assert.equal(checkSaleEdit(before, { ...after, lines: [{ ...two, qty: 30 }, loose] }, 'wrong-quantity').problem, 'not-whole-pieces');
  });

  test('an end of day with cartons matches when the right money is handed over', () => {
    const c = checkHandover({
      movements: [{ itemId: 'milo', leftShelf: 48, sold: 48, listPrice: two.listPrice, listTotal: lineListTotal(two) }],
      recorded: lineTotal(two), priceChanges: 0, handedOver: { cash: naira(16000), transfer: 0, pos: 0 },
    });
    assert.deepEqual([c.status, c.moneyMissing, c.over], ['matches', 0, 0]);
  });
});

describe('remembering what a few were sold for', () => {
  const day = (d: number) => new Date(2026, 11, d);
  const sold = (at: Date, size: number, price: number, more: { itemId?: string; word?: string; voided?: boolean } = {}) => ({
    at,
    voided: more.voided ?? false,
    lines: [{ itemId: more.itemId ?? 'water', pack: { word: more.word ?? 'group', size, listPrice: 1, price } }],
  });

  test('the newest price for that many, whatever order the sales are in', () => {
    const sales = [sold(day(5), 3, 12000), sold(day(2), 3, 10000), sold(day(6), 5, 20000)];
    assert.deepEqual(lastGroupPrice(sales, 'water', 3), { price: 12000, at: day(5) });
  });

  test('not from another product, a carton, a cancelled sale or another count', () => {
    const sales = [
      sold(day(1), 3, 1, { itemId: 'milo' }),
      sold(day(2), 3, 2, { word: 'carton' }),
      sold(day(3), 3, 3, { voided: true }),
      sold(day(4), 4, 4),
    ];
    assert.equal(lastGroupPrice(sales, 'water', 3), null);
  });
});
