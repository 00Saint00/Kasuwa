/// <reference types="node" />
// Tests run in Node (`npm test`), so only test files see Node types; app code never does.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { naira } from './money.ts';
import {
  compareBuyingPrice,
  costPerPiece,
  describePieces,
  moneySpent,
  sellingBelowCost,
  splitPieces,
  stockLevel,
  stockOnShelfWorth,
  toPieces,
  weightedAverageCost,
} from './stock.ts';

describe('cartons and pieces', () => {
  test('2 cartons of 40 = 80 pieces (screen 12)', () => {
    assert.equal(toPieces(2, 40), 80);
  });

  test('cartons plus loose pieces', () => {
    assert.equal(toPieces(2, 40, 5), 85);
  });

  test('32 pieces in cartons of 40 shows as "0 cartons + 32" (screen 10)', () => {
    assert.deepEqual(splitPieces(32, 40), { packs: 0, loose: 32 });
    assert.equal(describePieces(32, 40), '0 cartons + 32');
  });

  test('exact cartons drop the "+ 0"; one carton is singular', () => {
    assert.equal(describePieces(80, 40), '2 cartons');
    assert.equal(describePieces(40, 40), '1 carton');
    assert.equal(describePieces(45, 40), '1 carton + 5');
  });

  test('other pack words: 1 pack = 12 sachets', () => {
    assert.equal(describePieces(30, 12, 'pack'), '2 packs + 6');
  });

  test('empty shelf reads "0 cartons + 0"', () => {
    assert.equal(describePieces(0, 40), '0 cartons + 0');
  });

  test('oversold stock (sold offline before stock was entered) stays readable', () => {
    assert.deepEqual(splitPieces(-3, 40), { packs: 0, loose: -3 });
    assert.deepEqual(splitPieces(-45, 40), { packs: -1, loose: -5 });
  });

  test('refuses part-pieces and zero-size packs', () => {
    assert.throws(() => toPieces(1.5, 40), RangeError);
    assert.throws(() => toPieces(1, 0), RangeError);
    assert.throws(() => splitPieces(10, 0), RangeError);
  });
});

describe('buying price', () => {
  test('carton cost to piece cost: ₦11,200 for 40 = ₦280 (screen 12)', () => {
    assert.equal(costPerPiece(naira(11_200), 40), naira(280));
  });

  test('carton cost that does not divide evenly rounds to the nearest kobo', () => {
    assert.equal(costPerPiece(naira(1_000), 3), 33_333); // ₦333.33
  });

  test('weighted average: 32 at ₦230 + 80 at ₦280 = ₦265.71', () => {
    const avg = weightedAverageCost({ pieces: 32, avgCost: naira(230) }, { pieces: 80, totalCost: naira(80 * 280) });
    assert.equal(avg, 26_571);
  });

  test('same price in = same average out', () => {
    assert.equal(
      weightedAverageCost({ pieces: 10, avgCost: naira(300) }, { pieces: 20, totalCost: naira(6_000) }),
      naira(300),
    );
  });

  test('empty or oversold shelf uses the new batch price', () => {
    assert.equal(weightedAverageCost({ pieces: 0, avgCost: naira(230) }, { pieces: 40, totalCost: naira(11_200) }), naira(280));
    assert.equal(weightedAverageCost({ pieces: -2, avgCost: naira(230) }, { pieces: 40, totalCost: naira(11_200) }), naira(280));
  });

  test('"You paid more this time": ₦230 → ₦280 selling at ₦300 suggests ₦360 (screen 12)', () => {
    const r = compareBuyingPrice({ lastCost: naira(230), newCost: naira(280), sellingPrice: naira(300) });
    assert.deepEqual(r, {
      kind: 'paid-more',
      from: naira(230),
      to: naira(280),
      marginNow: naira(20), // "At ₦300 you now make only ₦20 a piece"
      suggestedPrice: naira(360),
    });
  });

  test('cheaper or unchanged buying price makes no suggestion', () => {
    assert.equal(compareBuyingPrice({ lastCost: naira(280), newCost: naira(230), sellingPrice: naira(300) }).kind, 'cheaper');
    assert.equal(compareBuyingPrice({ lastCost: naira(230), newCost: naira(230), sellingPrice: naira(300) }).kind, 'same');
  });

  test('suggestion never goes below the new buying price', () => {
    const r = compareBuyingPrice({ lastCost: naira(100), newCost: naira(105), sellingPrice: naira(100) });
    assert.equal(r.kind, 'paid-more');
    if (r.kind === 'paid-more') assert.ok(r.suggestedPrice >= naira(105));
  });

  test('selling at ₦300 below ₦320 cost loses ₦20 a piece (screen 12b)', () => {
    assert.deepEqual(sellingBelowCost(naira(300), naira(320)), { below: true, lossPerPiece: naira(20) });
    assert.deepEqual(sellingBelowCost(naira(360), naira(280)), { below: false, lossPerPiece: 0 });
  });
});

describe('shop totals and levels', () => {
  test('stock on shelf is worth: Indomie Chicken 32 × ₦300 = ₦9,600 (screen 10)', () => {
    assert.equal(stockOnShelfWorth([{ pieces: 32, sellingPrice: naira(300), avgCost: naira(230), lowStockLevel: 10 }]), naira(9_600));
  });

  test('oversold items do not reduce the shelf value', () => {
    const items = [
      { pieces: 10, sellingPrice: naira(100), avgCost: naira(80), lowStockLevel: 5 },
      { pieces: -4, sellingPrice: naira(500), avgCost: naira(400), lowStockLevel: 5 },
    ];
    assert.equal(stockOnShelfWorth(items), naira(1_000));
  });

  test('money spent adds up every batch', () => {
    assert.equal(moneySpent([{ totalCost: naira(9_200) }, { totalCost: naira(4_500) }]), naira(13_700));
  });

  test('Out at 0, Low at or under the warn level, otherwise fine (screen 9)', () => {
    assert.equal(stockLevel(0, 10), 'out');
    assert.equal(stockLevel(8, 10), 'low');
    assert.equal(stockLevel(10, 10), 'low');
    assert.equal(stockLevel(32, 10), 'ok');
  });
});
