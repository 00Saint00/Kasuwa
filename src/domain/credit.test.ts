/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { checkDebtPayment, customerBalance, daysOwing, type CreditSale, type DebtPayment } from './credit.ts';
import { checkHandover, checkMyDay } from './handover.ts';
import { naira } from './money.ts';
import { matchNames, normaliseName, sameName } from './names.ts';
import { paymentBreakdown } from './profit.ts';
import { checkPayments, needsCustomer, payLaterAmount, soldByMethod } from './sale.ts';

const day = (d: number, h = 12) => new Date(2026, 11, d, h);

const sale = (id: string, d: number, payments: CreditSale['payments'], voided = false): CreditSale => ({ id, at: day(d), voided, payments });
const paid = (id: string, d: number, amount: number, method: DebtPayment['method'] = 'cash'): DebtPayment => ({
  id,
  at: day(d, 17),
  amount: naira(amount),
  method,
});

describe('Pay later at the till', () => {
  test('a ₦4,500 Pay later sale adds up, and needs a customer', () => {
    const payments = [{ method: 'later' as const, amount: naira(4_500) }];
    assert.equal(checkPayments(naira(4_500), payments).ok, true);
    assert.equal(needsCustomer(payments), true);
    assert.equal(payLaterAmount(payments), naira(4_500));
  });

  test('part now, part later: ₦2,000 cash + ₦2,500 Pay later', () => {
    const payments = [
      { method: 'cash' as const, amount: naira(2_000) },
      { method: 'later' as const, amount: naira(2_500) },
    ];
    assert.equal(checkPayments(naira(4_500), payments).ok, true);
    assert.equal(payLaterAmount(payments), naira(2_500));
  });

  test('a cash sale needs no customer', () => {
    assert.equal(needsCustomer([{ method: 'cash', amount: naira(300) }]), false);
  });

  test('Pay later shows in "how they paid" and the money-by-method totals', () => {
    const sales = [
      { voided: false, lines: [], payments: [{ method: 'cash' as const, amount: naira(500) }] },
      { voided: false, lines: [], payments: [{ method: 'later' as const, amount: naira(500) }] },
    ];
    const r = paymentBreakdown(sales);
    assert.equal(r.later.amount, naira(500));
    assert.equal(r.cash.percent + r.later.percent, 100);
    assert.equal(soldByMethod(sales).later, naira(500));
  });
});

describe("what a customer owes (Mama Chidi's report)", () => {
  const sales = [sale('s1', 3, [{ method: 'later', amount: naira(4_500) }])];

  test('owes ₦4,500 since 3 Dec straight after the sale', () => {
    const b = customerBalance(sales, []);
    assert.equal(b.owed, naira(4_500));
    assert.deepEqual(b.owedSince, day(3));
    assert.equal(b.paidInFullOn, null);
  });

  test('pays ₦2,500, then ₦2,000: "Paid in full on 10 Dec", with the owing after each line', () => {
    const b = customerBalance(sales, [paid('p1', 6, 2_500), paid('p2', 10, 2_000, 'transfer')]);
    assert.equal(b.owed, 0);
    assert.deepEqual(b.paidInFullOn, day(10, 17));
    assert.equal(b.owedSince, null);
    assert.deepEqual(
      b.ledger.map((e) => [e.kind, e.amount, e.balance]),
      [
        ['sale', naira(4_500), naira(4_500)],
        ['payment', naira(2_500), naira(2_000)],
        ['payment', naira(2_000), 0],
      ],
    );
  });

  test('payments clear the oldest sale first, so "since" moves to the next one', () => {
    const two = [...sales, sale('s2', 8, [{ method: 'later', amount: naira(1_000) }])];
    const b = customerBalance(two, [paid('p1', 9, 4_500)]);
    assert.equal(b.owed, naira(1_000));
    assert.deepEqual(b.owedSince, day(8));
  });

  test('only the Pay later part of a split sale is owed', () => {
    const b = customerBalance(
      [sale('s1', 3, [{ method: 'cash', amount: naira(2_000) }, { method: 'later', amount: naira(2_500) }])],
      [],
    );
    assert.equal(b.owed, naira(2_500));
  });

  test('a voided Pay later sale is no longer owed; money already paid shows as overpaid', () => {
    const b = customerBalance([sale('s1', 3, [{ method: 'later', amount: naira(4_500) }], true)], [paid('p1', 4, 1_000)]);
    assert.equal(b.owed, 0);
    assert.equal(b.overpaid, naira(1_000));
    assert.equal(b.paidInFullOn, null);
  });

  test('owing again after paying in full clears the "paid in full" date', () => {
    const b = customerBalance(
      [...sales, sale('s2', 12, [{ method: 'later', amount: naira(800) }])],
      [paid('p1', 6, 4_500)],
    );
    assert.equal(b.owed, naira(800));
    assert.equal(b.paidInFullOn, null);
    assert.deepEqual(b.owedSince, day(12));
  });

  test('days owing counts calendar days', () => {
    assert.equal(daysOwing(day(3, 20), day(10, 8)), 7);
    assert.equal(daysOwing(day(10, 8), day(10, 20)), 0);
  });
});

describe('Payment received', () => {
  test('part payments are fine and say what is left', () => {
    assert.deepEqual(checkDebtPayment(naira(4_500), naira(2_500)), { ok: true, left: naira(2_000) });
  });
  test('more than owed is refused', () => {
    assert.equal(checkDebtPayment(naira(2_000), naira(2_500)).problem, 'more-than-owed');
  });
  test('an empty amount or nothing owed is refused', () => {
    assert.equal(checkDebtPayment(naira(2_000), null).problem, 'no-amount');
    assert.equal(checkDebtPayment(0, naira(100)).problem, 'nothing-owed');
  });
});

describe('end of day with Pay later', () => {
  test("Amaka's ₦4,500 Pay later sale is not expected in her cash", () => {
    const r = checkMyDay({ cash: naira(3_000), transfer: 0, pos: 0, later: naira(4_500) }, { cash: naira(3_000), transfer: 0 });
    assert.equal(r.status, 'matches');
    assert.equal(r.payLater, naira(4_500));
  });

  test('money collected for an earlier sale is expected in the cash', () => {
    const sold = { cash: naira(3_000), transfer: 0, pos: 0 };
    assert.equal(checkMyDay(sold, { cash: naira(5_500), transfer: 0 }, { cash: naira(2_500) }).status, 'matches');
    assert.equal(checkMyDay(sold, { cash: naira(3_000), transfer: 0 }, { cash: naira(2_500) }).status, 'less');
  });

  test('only a collection, no sales, is still something to hand over', () => {
    const r = checkMyDay({ cash: 0, transfer: 0, pos: 0 }, { cash: 0, transfer: 0 }, { cash: naira(2_500) });
    assert.equal(r.status, 'less');
  });

  test("owner's check: Pay later is not missing money, and collections are expected", () => {
    const r = checkHandover({
      movements: [{ itemId: 'indomie', leftShelf: 15, sold: 15, listPrice: naira(300) }], // ₦4,500
      recorded: naira(4_500),
      priceChanges: 0,
      handedOver: { cash: naira(2_500), transfer: 0, pos: 0 },
      payLater: naira(4_500),
      collected: naira(2_500),
    });
    assert.equal(r.status, 'matches');
    assert.equal(r.moneyMissing, 0);
  });

  test('a collection that was not handed over is missing', () => {
    const r = checkHandover({ movements: [], recorded: 0, priceChanges: 0, handedOver: { cash: 0, transfer: 0, pos: 0 }, collected: naira(2_500) });
    assert.equal(r.status, 'money-missing');
    assert.equal(r.moneyMissing, naira(2_500));
  });
});

describe('matching names', () => {
  test('"Mama Chidi\'s", "mama  chidi" and "Mama Chidi" are the same person', () => {
    assert.equal(normaliseName("Mama Chidi's"), 'mama chidi');
    assert.equal(sameName('mama  chidi', 'Mama Chidi'), true);
    assert.equal(sameName('Mama Chidi', 'Mama Ngozi'), false);
  });

  test('typing finds people by the start of any word, exact name first', () => {
    const people = ['Mama Chidi', 'Mr Emeka', 'Chidi', 'Iya Basira'];
    assert.deepEqual(matchNames('chi', people, (x) => x), ['Chidi', 'Mama Chidi']);
    assert.deepEqual(matchNames('ma ch', people, (x) => x), ['Mama Chidi']);
    assert.deepEqual(matchNames('', people, (x) => x), []);
  });
});
