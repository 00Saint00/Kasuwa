/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { loadText, SAVE_VERSION, saveText, type SavedShop } from './persist.ts';
import type { ShopData } from './types';

const fresh = {
  shop: { name: 'Sample' },
  people: [{ id: 'ngozi' }],
  items: [{ id: 'sample-item' }],
  sales: [{ id: 'sample-sale' }],
  countRequests: [],
} as unknown as ShopData;

const at = new Date('2026-12-09T10:30:00.000Z');
const mine = {
  data: { shop: { name: 'Ngozi Stores' }, people: [], items: [{ id: 'indomie', addedAt: at }], sales: [{ id: 's1', at, note: 'Paid at 2026' }] },
  stockCheckDraft: { startedAt: at, itemIds: ['indomie'], counts: { indomie: 30 }, recorded: { indomie: 32 } },
  staffCountLists: { amaka: { startedAt: at, itemIds: ['indomie'] } },
} as unknown as SavedShop;

describe('keeping the shop when the app closes', () => {
  test('what is saved comes back the same, with dates as dates', () => {
    const back = loadText(saveText(mine), fresh)!;
    const sale = (back.data.sales as unknown as { at: Date; note: string }[])[0];
    assert.ok(sale.at instanceof Date);
    assert.equal(sale.at.getTime(), at.getTime());
    assert.equal(sale.note, 'Paid at 2026');
    assert.ok(back.stockCheckDraft!.startedAt instanceof Date);
    assert.deepEqual(back.stockCheckDraft!.counts, { indomie: 30 });
    assert.ok(back.staffCountLists.amaka.startedAt instanceof Date);
  });

  test('nothing saved, damaged text or an older version starts from the sample shop', () => {
    assert.equal(loadText(null, fresh), null);
    assert.equal(loadText('{not json', fresh), null);
    assert.equal(loadText(JSON.stringify({ version: SAVE_VERSION - 1, data: mine.data }), fresh), null);
    assert.equal(loadText(JSON.stringify({ version: SAVE_VERSION, data: { shop: { name: 'x' } } }), fresh), null);
  });

  test('a list added since the save starts empty, never filled with sample data', () => {
    const back = loadText(saveText(mine), fresh)!;
    assert.deepEqual(back.data.countRequests, []);
    assert.equal((back.data.items as unknown as { id: string }[])[0].id, 'indomie');
  });
});
