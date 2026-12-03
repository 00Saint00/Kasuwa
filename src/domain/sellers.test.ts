/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { naira } from './money.ts';
import { familyShares, notSelling, rankItems, type SoldLine } from './sellers.ts';

const lines: SoldLine[] = [
  { itemId: 'indomie', qty: 50, unitPrice: naira(300), unitCost: naira(230) }, // ₦15,000, profit ₦3,500
  { itemId: 'indomie', qty: 36, unitPrice: naira(300), unitCost: naira(230) }, // 86 sold in all
  { itemId: 'peak', qty: 64, unitPrice: naira(150), unitCost: naira(125) }, // ₦9,600
  { itemId: 'coke', qty: 41, unitPrice: naira(350), unitCost: naira(250) }, // ₦14,350
];
const ids = ['indomie', 'peak', 'coke', 'tin'];

describe('best and slow sellers (screen 19)', () => {
  test('most sold: Indomie 86, Peak 64, Coke 41, and the tin that sold nothing last', () => {
    const r = rankItems(lines, ids, 'most-sold');
    assert.deepEqual(
      r.map((x) => [x.itemId, x.qty, x.rank]),
      [
        ['indomie', 86, 1],
        ['peak', 64, 2],
        ['coke', 41, 3],
        ['tin', 0, 4],
      ],
    );
    assert.equal(r[0].value, naira(25_800));
  });

  test('least sold puts items with no sales first', () => {
    assert.deepEqual(
      rankItems(lines, ids, 'least-sold').map((x) => x.itemId),
      ['tin', 'coke', 'peak', 'indomie'],
    );
  });

  test('most money: Coke beats Peak even though fewer were sold', () => {
    assert.deepEqual(
      rankItems(lines, ids, 'most-money').map((x) => x.itemId),
      ['indomie', 'coke', 'peak', 'tin'],
    );
  });

  test('most profit uses the buying price saved on each sale line', () => {
    const r = rankItems(lines, ids, 'most-profit');
    assert.deepEqual(r.map((x) => x.itemId), ['indomie', 'coke', 'peak', 'tin']);
    assert.equal(r[0].profit, naira(86 * 70));
    assert.equal(r[1].profit, naira(41 * 100));
  });

  test('family shares add up to 100 and leave out families that sold nothing', () => {
    const family = (id: string) => (id === 'coke' ? 'coke' : id === 'peak' || id === 'tin' ? 'peak-milk' : 'indomie');
    const r = familyShares(rankItems(lines, ids, 'most-sold'), family);
    assert.deepEqual(
      r.map((f) => [f.familyId, f.value, f.percent]),
      [
        ['indomie', naira(25_800), 52],
        ['coke', naira(14_350), 29],
        ['peak-milk', naira(9_600), 19],
      ],
    );
    assert.equal(familyShares([], family).length, 0);
  });
});

describe('not selling', () => {
  const now = new Date(2026, 11, 30, 12);
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);
  const items = [
    { id: 'tin', pieces: 2, avgCost: naira(900) },
    { id: 'rice', pieces: 10, avgCost: naira(5_000), addedAt: daysAgo(40) },
    { id: 'new', pieces: 24, avgCost: naira(400), addedAt: daysAgo(3) },
    { id: 'indomie', pieces: 30, avgCost: naira(230) },
    { id: 'empty', pieces: 0, avgCost: naira(100) },
  ];
  const lastSold = new Map([
    ['tin', daysAgo(25)],
    ['indomie', daysAgo(1)],
    ['empty', daysAgo(60)],
  ]);

  test('no sale in 21 days, or never sold: listed with the money tied up, biggest first', () => {
    assert.deepEqual(notSelling(items, lastSold, now), [
      { itemId: 'rice', pieces: 10, tiedUp: naira(50_000), daysSinceSale: null },
      { itemId: 'tin', pieces: 2, tiedUp: naira(1_800), daysSinceSale: 25 },
    ]);
  });

  test('a product added 3 days ago is not called slow yet; an empty shelf is not "stock not selling"', () => {
    const ids = notSelling(items, lastSold, now).map((x) => x.itemId);
    assert.equal(ids.includes('new'), false);
    assert.equal(ids.includes('empty'), false);
  });
});
