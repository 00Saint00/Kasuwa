/// <reference types="node" />
// Tests run in Node (`npm test`), so only test files see Node types; app code never does.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { naira } from './money.ts';
import { payAllWith, type SaleLine } from './sale.ts';
import { canEditSale, checkSaleEdit, describeSaleEdit, stockBack } from './saleEdit.ts';

const now = new Date(2026, 11, 1, 15, 0);
const line = (itemId: string, qty: number, price = 300): SaleLine => ({
  itemId,
  qty,
  listPrice: naira(price),
  unitPrice: naira(price),
  unitCost: naira(price - 70),
});
// Indomie ×3 @₦300 + Coke ×1 @₦350 = ₦1,250 cash
const before = { lines: [line('indomie', 3), line('coke', 1, 350)], payments: payAllWith(naira(1_250), 'cash') };

describe('who can fix a sale', () => {
  const sale = { at: new Date(2026, 11, 1, 10, 0), staffId: 'amaka', voided: false };
  const base = { sale, personId: 'amaka', byOwner: false, now, handoverSent: false };

  test('a salesperson changes their own sale themselves today, before their end of day', () => {
    assert.deepEqual(canEditSale(base), { ok: true, needsOwner: false });
  });

  test('after their end of day, or on a later day, the change goes to the owner', () => {
    assert.deepEqual(canEditSale({ ...base, handoverSent: true }), { ok: true, needsOwner: true });
    assert.deepEqual(canEditSale({ ...base, now: new Date(2026, 11, 2, 9, 0) }), { ok: true, needsOwner: true });
  });

  test("never someone else's sale, a voided one, or one more than a week old", () => {
    assert.deepEqual(canEditSale({ ...base, personId: 'tunde' }), { ok: false, why: 'not-yours' });
    assert.deepEqual(canEditSale({ ...base, sale: { ...sale, voided: true } }), { ok: false, why: 'voided' });
    assert.deepEqual(canEditSale({ ...base, now: new Date(2026, 11, 9, 9, 0) }), { ok: false, why: 'too-old' });
  });

  test('the owner can fix any sale that is not voided', () => {
    assert.deepEqual(canEditSale({ ...base, personId: 'ngozi', byOwner: true, now: new Date(2026, 11, 9) }), { ok: true, needsOwner: false });
    assert.equal(canEditSale({ ...base, byOwner: true, sale: { ...sale, voided: true } }).ok, false);
  });
});

describe('fixing a sale', () => {
  test('3 → 2 Indomie: one piece back on the shelf, total ₦1,250 → ₦950', () => {
    const after = { lines: [line('indomie', 2), line('coke', 1, 350)], payments: payAllWith(naira(950), 'cash') };
    assert.deepEqual(describeSaleEdit(before, after), [
      { kind: 'qty', itemId: 'indomie', from: 3, to: 2 },
      // Still all cash: only the total changed, so no separate payment line.
      { kind: 'total', from: naira(1_250), to: naira(950) },
    ]);
    assert.deepEqual(stockBack(before.lines, after.lines), { indomie: 1 });
    assert.equal(checkSaleEdit(before, after, 'wrong-quantity').ok, true);
  });

  test('removing the Coke puts it back; paid by transfer instead of cash', () => {
    const after = { lines: [line('indomie', 3)], payments: payAllWith(naira(900), 'transfer') };
    const changes = describeSaleEdit(before, after);
    assert.deepEqual(changes[0], { kind: 'removed', itemId: 'coke', qty: 1 });
    assert.deepEqual(stockBack(before.lines, after.lines), { coke: 1 });
  });

  test('only the payment method changed: no stock moves, total stays', () => {
    const after = { lines: before.lines, payments: payAllWith(naira(1_250), 'transfer') };
    assert.deepEqual(
      describeSaleEdit(before, after).map((c) => c.kind),
      ['payment'],
    );
    assert.deepEqual(stockBack(before.lines, after.lines), {});
  });

  test('payments must add up to the new total', () => {
    const after = { lines: [line('indomie', 2), line('coke', 1, 350)], payments: before.payments };
    const r = checkSaleEdit(before, after, 'wrong-quantity');
    assert.equal(r.ok, false);
    assert.equal(r.problem, 'payments');
    assert.equal(r.payment.problem, 'over');
  });

  test('a reason is required', () => {
    const after = { lines: before.lines, payments: payAllWith(naira(1_250), 'pos') };
    assert.equal(checkSaleEdit(before, after, null).problem, 'choose-a-reason');
  });

  test('nothing changed, nothing left, or new items added are refused', () => {
    assert.equal(checkSaleEdit(before, before, 'other').problem, 'nothing-changed');
    assert.equal(checkSaleEdit(before, { lines: [], payments: [] }, 'other').problem, 'no-items');
    assert.equal(
      checkSaleEdit(before, { lines: [...before.lines, line('milo', 1)], payments: payAllWith(naira(1_550), 'cash') }, 'other')
        .problem,
      'added-items',
    );
  });
});
