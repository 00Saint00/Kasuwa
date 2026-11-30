/// <reference types="node" />
// Tests run in Node (`npm test`), so only test files see Node types; app code never does.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { naira } from './money.ts';
import { adjustmentFor, checkRow, summariseStockCheck, type CountRow } from './stockCheck.ts';

describe('stock check rows', () => {
  test('Indomie Chicken: records say 32, counted 30 → 2 fewer (screen 14)', () => {
    const r = checkRow({ itemId: 'indomie', recorded: 32, counted: 30, unitCost: naira(230) });
    assert.equal(r.kind, 'missing');
    assert.equal(r.difference, -2);
    assert.equal(r.value, naira(460)); // valued at the buying price
    assert.equal(r.needsReason, true);
  });

  test('Peak Milk sachet: records 140, counted 137 → 3 missing', () => {
    const r = checkRow({ itemId: 'peak', recorded: 140, counted: 137, unitCost: naira(300), reason: 'missing' });
    assert.equal(r.difference, -3);
    assert.equal(r.value, naira(900));
    assert.equal(r.needsReason, false);
  });

  test('more on the shelf than the records is "extra"', () => {
    assert.equal(checkRow({ itemId: 'coke', recorded: 48, counted: 50, unitCost: naira(250) }).kind, 'extra');
  });

  test('matching and not-yet-counted rows need no reason', () => {
    assert.equal(checkRow({ itemId: 'a', recorded: 15, counted: 15, unitCost: 1 }).kind, 'matches');
    assert.equal(checkRow({ itemId: 'a', recorded: 15, counted: null, unitCost: 1 }).kind, 'not-counted');
  });
});

describe('stock check summary', () => {
  const rows: CountRow[] = [
    { itemId: 'coke-50cl', recorded: 48, counted: 48, unitCost: naira(250) },
    { itemId: 'peak', recorded: 140, counted: 137, unitCost: naira(300), reason: 'missing' },
    { itemId: 'belle-full', recorded: 15, counted: 15, unitCost: naira(200) },
    { itemId: 'coke-1l', recorded: 48, counted: 47, unitCost: naira(200), reason: 'missing' },
  ];

  test('"Differences found: 2 items · ₦1,100" (screen 14b)', () => {
    const s = summariseStockCheck(rows);
    assert.equal(s.itemsWithDifferences, 2);
    assert.equal(s.missingValue, naira(1_100));
    assert.equal(s.extraValue, 0);
    assert.equal(s.canFinish, true);
  });

  test('"12 of 40 items counted · 30%"', () => {
    const many: CountRow[] = Array.from({ length: 40 }, (_, i) => ({
      itemId: `i${i}`,
      recorded: 10,
      counted: i < 12 ? 10 : null,
      unitCost: 100,
    }));
    const s = summariseStockCheck(many);
    assert.equal(s.counted, 12);
    assert.equal(s.percent, 30);
    assert.equal(s.canFinish, false);
  });

  test('progress rounds down: 39 of 40 is 97%, never 100% early', () => {
    const many: CountRow[] = Array.from({ length: 40 }, (_, i) => ({ itemId: `i${i}`, recorded: 1, counted: i < 39 ? 1 : null, unitCost: 1 }));
    assert.equal(summariseStockCheck(many).percent, 97);
  });

  test('cannot finish while a difference has no reason', () => {
    const s = summariseStockCheck([{ itemId: 'peak', recorded: 140, counted: 137, unitCost: naira(300) }]);
    assert.equal(s.canFinish, false);
  });

  test('an empty check cannot be finished', () => {
    assert.equal(summariseStockCheck([]).canFinish, false);
  });
});

describe('stock adjustments', () => {
  test('records become what was counted, with the reason', () => {
    assert.deepEqual(adjustmentFor({ itemId: 'peak', recorded: 140, counted: 137, unitCost: naira(300), reason: 'damaged' }), {
      itemId: 'peak',
      qty: -3,
      reason: 'damaged',
    });
  });

  test('no adjustment when the count matches', () => {
    assert.equal(adjustmentFor({ itemId: 'a', recorded: 5, counted: 5, unitCost: 1 }), null);
  });

  test('refuses to save a difference without a reason', () => {
    assert.throws(() => adjustmentFor({ itemId: 'a', recorded: 5, counted: 3, unitCost: 1 }));
  });
});
