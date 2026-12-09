/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { countDifference, isCountLocked, piecesAfterAccepting, reviewCounts, soldAroundCount, soldSince } from './stockCount.ts';

const at = (h: number, m = 0) => new Date(2026, 11, 9, h, m);

describe('reviewCounts', () => {
  test('everyone matches the records', () => {
    assert.deepEqual(reviewCounts([{ counted: 23, recorded: 23 }, { counted: 23, recorded: 23 }]), {
      kind: 'matches',
      difference: 0,
      counts: 2,
    });
  });

  test('two people agree pieces are missing', () => {
    const r = reviewCounts([{ counted: 21, recorded: 23 }, { counted: 21, recorded: 23 }]);
    assert.equal(r.kind, 'missing');
    assert.equal(r.difference, -2);
    assert.equal(r.counts, 2);
  });

  test('counts made at different times agree once sales in between are allowed for', () => {
    // Amaka counted 21 at 10:00 when the records said 23. Five were sold. John counted 16 at 15:00 when they said 18.
    const r = reviewCounts([{ counted: 21, recorded: 23 }, { counted: 16, recorded: 18 }]);
    assert.equal(r.kind, 'missing');
    assert.equal(r.difference, -2);
  });

  test('counts that disagree with each other need counting again', () => {
    const r = reviewCounts([{ counted: 23, recorded: 23 }, { counted: 21, recorded: 23 }]);
    assert.equal(r.kind, 'disagree');
    assert.equal(r.difference, null);
  });

  test('more than the records', () => {
    assert.equal(reviewCounts([{ counted: 26, recorded: 23 }]).kind, 'extra');
  });

  test('needs at least one count', () => {
    assert.throws(() => reviewCounts([]));
  });
});

describe('piecesAfterAccepting', () => {
  test('moves the records by the difference, so later sales stay', () => {
    // Counted 21 when records said 23; 5 sold since, records now 18. Accepting gives 16, not 21.
    assert.equal(piecesAfterAccepting(18, { counted: 21, recorded: 23 }), 16);
    assert.equal(countDifference({ counted: 21, recorded: 23 }), -2);
  });

  test('extra pieces are added the same way', () => {
    assert.equal(piecesAfterAccepting(18, { counted: 26, recorded: 23 }), 21);
  });
});

describe('isCountLocked', () => {
  test('open during the day until an end of day is sent after it', () => {
    assert.equal(isCountLocked({ at: at(10) }, [], at(15)), false);
    assert.equal(isCountLocked({ at: at(10) }, [at(9)], at(15)), false);
    assert.equal(isCountLocked({ at: at(10) }, [at(18)], at(19)), true);
  });

  test('locked the next day even if no end of day was sent', () => {
    assert.equal(isCountLocked({ at: at(10) }, [], new Date(2026, 11, 10, 8)), true);
  });
});

describe('sales around a count', () => {
  const sales = [
    { at: at(9, 55), qty: 1 },
    { at: at(10, 5), qty: 2 },
    { at: at(11), qty: 3 },
  ];

  test('sales within 10 minutes either side are pointed out', () => {
    assert.equal(soldAroundCount(at(10), sales), 3);
    assert.equal(soldAroundCount(at(12), sales), 0);
  });

  test('sold since the count', () => {
    assert.equal(soldSince(at(10), sales), 5);
  });
});
