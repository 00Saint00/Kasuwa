/// <reference types="node" />
// Tests run in Node (`npm test`), so only test files see Node types; app code never does.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { floorToStep, naira, sum, toNaira } from './money.ts';

describe('money in kobo', () => {
  test('naira to kobo and back', () => {
    assert.equal(naira(12_500), 1_250_000);
    assert.equal(toNaira(1_250_000), 12_500);
    assert.equal(naira(0.1) + naira(0.2), naira(0.3));
  });

  test('sum adds exactly', () => {
    assert.equal(sum([naira(0.1), naira(0.2)]), naira(0.3));
    assert.equal(sum([]), 0);
  });

  test('round down to a tidy step', () => {
    assert.equal(floorToStep(36_521, naira(10)), naira(360));
  });
});
