/// <reference types="node" />
// Tests run in Node (`npm test`), so only test files see Node types; app code never does.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { checkHandover, checkMyDay, staffMonth } from './handover.ts';
import { naira } from './money.ts';

describe("salesperson's end of day", () => {
  const sold = { cash: naira(8_400), transfer: 0, pos: 0 };

  test('₦8,400 cash handed over for ₦8,400 cash sales matches (screen 31)', () => {
    const r = checkMyDay(sold, { cash: naira(8_400), transfer: 0 });
    assert.equal(r.status, 'matches');
    assert.equal(r.difference, 0);
  });

  test('₦7,900 handed over is "₦500 less than your sales" (screen 31c)', () => {
    const r = checkMyDay(sold, { cash: naira(7_900), transfer: 0 });
    assert.equal(r.status, 'less');
    assert.equal(r.difference, naira(-500));
  });

  test('handing over more says so too', () => {
    assert.equal(checkMyDay(sold, { cash: naira(9_000), transfer: 0 }).status, 'more');
  });

  test('nothing sold, nothing handed over: "No sales today" (screen 31b)', () => {
    assert.equal(checkMyDay({ cash: 0, transfer: 0, pos: 0 }, { cash: 0, transfer: 0 }).status, 'no-sales');
  });

  test('POS money is not handed over', () => {
    const r = checkMyDay({ cash: naira(1_000), transfer: 0, pos: naira(5_000) }, { cash: naira(1_000), transfer: 0 });
    assert.equal(r.status, 'matches');
    assert.equal(r.pos, naira(5_000));
  });

  test('right total but cash and transfer swapped is not called a match', () => {
    const r = checkMyDay({ cash: naira(1_000), transfer: naira(500), pos: 0 }, { cash: naira(500), transfer: naira(1_000) });
    assert.equal(r.difference, 0);
    assert.notEqual(r.status, 'matches');
  });
});

describe("owner's handover check", () => {
  test('Amaka: ₦4,500 unaccounted for, Peak Milk sachet 15 missing (screen 23)', () => {
    const r = checkHandover({
      movements: [
        { itemId: 'indomie', leftShelf: 50, sold: 50, listPrice: naira(300) }, // ₦15,000
        { itemId: 'peak-sachet', leftShelf: 30, sold: 15, listPrice: naira(300) }, // ₦9,000, 15 not recorded
      ],
      recorded: naira(19_500),
      priceChanges: 0,
      handedOver: { cash: naira(19_500), transfer: 0, pos: 0 },
    });
    assert.equal(r.status, 'money-missing');
    assert.equal(r.expected, naira(24_000));
    assert.equal(r.moneyMissing, naira(4_500));
    assert.deepEqual(r.itemsNotRecorded, [{ itemId: 'peak-sachet', pieces: 15, value: naira(4_500) }]);
  });

  test('everything matched, nothing missing (screen 23b)', () => {
    const r = checkHandover({
      movements: [{ itemId: 'indomie', leftShelf: 80, sold: 80, listPrice: naira(300) }],
      recorded: naira(24_000),
      priceChanges: 0,
      handedOver: { cash: naira(18_000), transfer: naira(6_000), pos: 0 },
    });
    assert.equal(r.status, 'matches');
    assert.equal(r.moneyMissing, 0);
    assert.deepEqual(r.itemsNotRecorded, []);
  });

  test('price changes with a reason explain money, so they are not "missing"', () => {
    const r = checkHandover({
      movements: [{ itemId: 'peak-sachet', leftShelf: 2, sold: 2, listPrice: naira(300) }],
      recorded: naira(500),
      priceChanges: naira(100), // ₦300 → ₦250 on 2 sachets
      handedOver: { cash: naira(500), transfer: 0, pos: 0 },
    });
    assert.equal(r.status, 'matches');
  });

  test('more handed over than expected is "over", never hidden', () => {
    const r = checkHandover({
      movements: [{ itemId: 'coke', leftShelf: 1, sold: 1, listPrice: naira(350) }],
      recorded: naira(350),
      priceChanges: 0,
      handedOver: { cash: naira(400), transfer: 0, pos: 0 },
    });
    assert.equal(r.status, 'over');
    assert.equal(r.over, naira(50));
  });

  test('no sales and nothing handed over is grey "No sales today", not a warning', () => {
    const r = checkHandover({ movements: [], recorded: 0, priceChanges: 0, handedOver: { cash: 0, transfer: 0, pos: 0 } });
    assert.equal(r.status, 'no-sales');
  });
});

describe('staff month', () => {
  test('Amaka, November: 2 days with money missing, ₦7,000 gap (screen 24)', () => {
    const r = staffMonth([
      { status: 'money-missing', moneyMissing: naira(4_500) },
      { status: 'matches', moneyMissing: 0 },
      { status: 'matches', moneyMissing: 0 },
      { status: 'money-missing', moneyMissing: naira(2_500) },
      { status: 'no-sales', moneyMissing: 0 },
      { status: 'matches', moneyMissing: 0 },
    ]);
    assert.deepEqual(r, { daysWithMoneyMissing: 2, moneyGap: naira(7_000), daysMatched: 3, daysNoSales: 1 });
  });
});
