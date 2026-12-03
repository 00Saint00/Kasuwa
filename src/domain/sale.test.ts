/// <reference types="node" />
// Tests run in Node (`npm test`), so only test files see Node types; app code never does.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { naira } from './money.ts';
import {
  checkPayments,
  checkPriceChange,
  discountSummary,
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
