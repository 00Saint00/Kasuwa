/// <reference types="node" />
// Tests run in Node (`npm test`), so only test files see Node types; app code never does.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { naira } from './money.ts';
import { paymentBreakdown, profitSummary, type RecordedSale } from './profit.ts';

const sale = (lines: [qty: number, price: number, cost: number][], payments: RecordedSale['payments'], voided = false): RecordedSale => ({
  voided,
  lines: lines.map(([qty, price, cost]) => ({ qty, unitPrice: naira(price), unitCost: naira(cost) })),
  payments,
});

describe('profit', () => {
  test('profit = money made − cost of items sold − shop expenses', () => {
    const sales = [
      sale([[3, 300, 230], [1, 350, 250]], [{ method: 'cash', amount: naira(1_250) }]),
      sale([[2, 250, 200]], [{ method: 'transfer', amount: naira(500) }]),
    ];
    const r = profitSummary(sales, [{ amount: naira(300) }]);
    assert.deepEqual(r, {
      moneyMade: naira(1_750),
      costOfItemsSold: naira(690 + 250 + 400),
      shopExpenses: naira(300),
      profit: naira(1_750 - 1_340 - 300),
      salesCount: 2,
    });
  });

  test('November figures from the designs: ₦520,000 − ₦396,600 − ₦29,200 = ₦94,200 (screen 7)', () => {
    // One line whose totals match the design's month.
    const r = profitSummary(
      [sale([[1, 520_000, 396_600]], [{ method: 'cash', amount: naira(520_000) }])],
      [{ amount: naira(29_200) }],
    );
    assert.equal(r.profit, naira(94_200));
  });

  test('uses the buying price saved on each sale line, not today’s price', () => {
    // Same item sold before and after the price went up: ₦230 then ₦280 a piece.
    const r = profitSummary(
      [sale([[60, 300, 230]], [{ method: 'cash', amount: naira(18_000) }]), sale([[10, 360, 280]], [{ method: 'cash', amount: naira(3_600) }])],
      [],
    );
    assert.equal(r.profit, naira(60 * 70 + 10 * 80));
  });

  test('voided sales leave every figure', () => {
    const r = profitSummary(
      [sale([[1, 1_250, 900]], [{ method: 'cash', amount: naira(1_250) }], true), sale([[1, 500, 400]], [{ method: 'pos', amount: naira(500) }])],
      [],
    );
    assert.equal(r.moneyMade, naira(500));
    assert.equal(r.salesCount, 1);
  });

  test('a loss is shown as a negative profit, not hidden', () => {
    assert.equal(profitSummary([sale([[1, 100, 80]], [{ method: 'cash', amount: naira(100) }])], [{ amount: naira(500) }]).profit, naira(-480));
  });

  test('no sales and no expenses is all zero', () => {
    assert.deepEqual(profitSummary([], []), { moneyMade: 0, costOfItemsSold: 0, shopExpenses: 0, profit: 0, salesCount: 0 });
  });
});

describe('how they paid', () => {
  test('split sales count towards each method', () => {
    const r = paymentBreakdown([
      sale([[1, 1_430, 1_000]], [
        { method: 'cash', amount: naira(1_000) },
        { method: 'transfer', amount: naira(430) },
      ]),
      sale([[1, 570, 400]], [{ method: 'pos', amount: naira(570) }]),
    ]);
    assert.equal(r.cash.amount, naira(1_000));
    assert.equal(r.transfer.amount, naira(430));
    assert.equal(r.pos.amount, naira(570));
  });

  test('percentages are whole numbers that add up to 100', () => {
    const r = paymentBreakdown([
      sale([[1, 1, 0]], [{ method: 'cash', amount: 1 }]),
      sale([[1, 1, 0]], [{ method: 'transfer', amount: 1 }]),
      sale([[1, 1, 0]], [{ method: 'pos', amount: 1 }]),
    ]);
    assert.equal(r.cash.percent + r.transfer.percent + r.pos.percent, 100);
  });

  test('design split: ₦18,400 / ₦14,200 / ₦5,900 → 48% / 37% / 15% (screen 7)', () => {
    const r = paymentBreakdown([
      sale([[1, 38_500, 0]], [
        { method: 'cash', amount: naira(18_400) },
        { method: 'transfer', amount: naira(14_200) },
        { method: 'pos', amount: naira(5_900) },
      ]),
    ]);
    assert.deepEqual([r.cash.percent, r.transfer.percent, r.pos.percent], [48, 37, 15]);
  });

  test('nothing sold is 0% everywhere', () => {
    assert.equal(paymentBreakdown([]).cash.percent, 0);
  });
});
