/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { naira } from './money.ts';
import { costAt, replayStock, type StockEvent } from './stockHistory.ts';

const t = (h: number) => new Date(2026, 11, 18, h);

describe('stock from history', () => {
  const events: StockEvent[] = [
    { at: t(8), itemId: 'milo', kind: 'in', pieces: 40, totalCost: naira(9_200) }, // ₦230 a piece
    { at: t(10), itemId: 'milo', kind: 'out', pieces: 15 },
    { at: t(12), itemId: 'milo', kind: 'in', pieces: 25, totalCost: naira(7_000) }, // ₦280 a piece
    { at: t(14), itemId: 'milo', kind: 'out', pieces: 5 },
    { at: t(18), itemId: 'milo', kind: 'adjust', delta: -2 }, // counted 2 fewer
  ];

  test('deliveries, sales and an accepted count give pieces left and the average buying price', () => {
    const milo = replayStock(events).milo;
    assert.equal(milo.pieces, 43);
    // 25 left at ₦230 + 25 at ₦280 → ₦255
    assert.equal(milo.avgCost, naira(255));
    assert.equal(milo.lastCost, naira(280));
  });

  test('two phones get the same answer whatever order the events arrived in', () => {
    const shuffled = [events[3], events[0], events[4], events[2], events[1]];
    assert.deepEqual(replayStock(shuffled), replayStock(events));
  });

  test('a sale and a delivery at the same moment: the delivery counts first', () => {
    const same: StockEvent[] = [
      { at: t(9), itemId: 'a', kind: 'out', pieces: 3 },
      { at: t(9), itemId: 'a', kind: 'in', pieces: 10, totalCost: naira(1_000) },
    ];
    assert.equal(replayStock(same).a.pieces, 7);
  });

  test('a sale before any stock goes below zero instead of being lost', () => {
    assert.equal(replayStock([{ at: t(9), itemId: 'a', kind: 'out', pieces: 2 }]).a.pieces, -2);
  });

  test('a hand-corrected buying price holds until the next delivery', () => {
    const fixed = replayStock([...events, { at: t(19), itemId: 'milo', kind: 'cost', cost: naira(250) }]).milo;
    assert.equal(fixed.avgCost, naira(250));
    assert.equal(fixed.pieces, 43);
  });

  test('the buying price at the time of a sale ignores later deliveries', () => {
    assert.equal(costAt(events, 'milo', t(10)), naira(230));
    assert.equal(costAt(events, 'milo', t(14)), naira(255));
  });

  test('replay collects the buying price at each sale line', () => {
    const costs: Record<string, number> = {};
    const withRefs = events.map((e, n) => (e.kind === 'out' ? { ...e, ref: `s${n}` } : e));
    replayStock(withRefs, {}, costs);
    assert.deepEqual(costs, { s1: naira(230), s3: naira(255) });
  });

  test('replay collects the buying price at a count, so missing pieces are valued without anyone sending a cost', () => {
    const costs: Record<string, number> = {};
    replayStock([...events, { at: t(14), itemId: 'milo', kind: 'adjust', delta: -2, ref: 'check' }], {}, costs);
    assert.equal(costs.check, naira(255));
  });

  test('demo items can start with stock outside the history', () => {
    const start = { b: { pieces: 12, avgCost: naira(100), lastCost: naira(100) } };
    assert.equal(replayStock([{ at: t(9), itemId: 'b', kind: 'out', pieces: 2 }], start).b.pieces, 10);
  });
});
