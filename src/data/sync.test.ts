/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { applyRecords, fingerprint, toRecords, type SyncWho } from './sync.ts';
import type { ShopData } from './types';

const at = new Date('2026-12-19T09:00:00.000Z');
const owner: SyncWho = { shopId: 's', personId: 'owner', isOwner: true };
const amaka: SyncWho = { shopId: 's', personId: 'amaka', isOwner: false };

const line = { itemId: 'milo', qty: 2, listPrice: 300, unitPrice: 300, unitCost: 230 };
const shop = {
  shop: { name: 'Test' },
  people: [{ id: 'owner', name: 'Ngozi', role: 'owner', active: true }],
  families: [],
  items: [{ id: 'milo', familyId: 'f', name: 'Milo', packWord: 'carton', piecesPerPack: 12, pieces: 40, avgCost: 230, lastCost: 230, sellingPrice: 300, lowStockLevel: 4 }],
  batches: [{ id: 'b1', itemId: 'milo', pieces: 40, totalCost: 9200, at, byId: 'owner' }],
  sales: [
    { id: 'sale-a', at, staffId: 'amaka', lines: [line], payments: [], voided: false, synced: false, edits: [{ at, byId: 'amaka', reason: 'wrong-quantity', before: { lines: [line], payments: [] } }] },
    { id: 'sale-t', at, staffId: 'tunde', lines: [line], payments: [], voided: false, synced: false },
  ],
  expenses: [{ id: 'e1', amount: 500, category: 'rent', at }],
  handovers: [],
  priceChanges: [],
  customers: [],
  debtPayments: [],
  stockChecks: [],
  staffCounts: [],
  countRequests: [],
  opening: { old: { pieces: 5, avgCost: 100, lastCost: 100 } },
} as unknown as ShopData;

describe('sync records', () => {
  test('buying prices and worked-out stock never leave the phone', () => {
    const text = JSON.stringify(toRecords(shop, owner).filter((r) => r.kind === 'sale' || r.kind === 'item'));
    assert.doesNotMatch(text, /unitCost|avgCost|lastCost|"pieces"|synced/);
  });

  test('the owner sends everything, including opening stock', () => {
    const kinds = new Set(toRecords(shop, owner).map((r) => r.kind));
    for (const k of ['shop', 'person', 'item', 'batch', 'sale', 'expense', 'opening']) assert.ok(kinds.has(k), k);
  });

  test('a salesperson sends only their own sales, nothing owner-only', () => {
    const recs = toRecords(shop, amaka);
    assert.deepEqual(recs.map((r) => `${r.kind}/${r.id}`), ['sale/sale-a']);
  });

  test('the same content gives the same fingerprint whatever the key order', () => {
    assert.equal(fingerprint({ a: 1, b: [{ x: 1, y: 2 }] }), fingerprint({ b: [{ y: 2, x: 1 }], a: 1 }));
    assert.notEqual(fingerprint({ a: 1 }), fingerprint({ a: 2 }));
  });

  test('fetched records add, replace and remove; dates come back as dates', () => {
    const next = applyRecords(shop, [
      { kind: 'expense', id: 'e2', data: { id: 'e2', amount: 900, category: 'rent', at: at.toISOString() } },
      { kind: 'item', id: 'milo', data: { id: 'milo', name: 'Milo 400g', sellingPrice: 350 } },
      { kind: 'sale', id: 'sale-t', data: {}, deleted: true },
      { kind: 'shop', id: 'shop', data: { name: 'Ngozi Stores' } },
    ]);
    assert.equal(next.expenses.length, 2);
    assert.ok(next.expenses[1].at instanceof Date);
    assert.equal(next.items[0].sellingPrice, 350);
    assert.equal(next.items[0].name, 'Milo 400g');
    assert.deepEqual(next.sales.map((s) => s.id), ['sale-a']);
    assert.equal(next.shop.name, 'Ngozi Stores');
  });

  test('a sale that came back from the server is marked as sent', () => {
    const next = applyRecords(shop, [{ kind: 'sale', id: 'sale-a', data: { id: 'sale-a', at: at.toISOString(), staffId: 'amaka', lines: [], payments: [], voided: false } }]);
    assert.equal(next.sales[0].synced, true);
  });
});
