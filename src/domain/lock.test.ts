/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { awayTooLong, LOCK_AFTER_MS, MOST_WRONG_PINS, readSaved, triesLeft, tryPin, type PinLock } from './lock.ts';

const hashOf = async (salt: string, pin: string) => `${salt}#${pin}`;
const lock: PinLock = { kind: 'pin', salt: 's', hash: 's#2580', fingerprint: false, wrong: 0 };

/** Types PINs one after another, keeping what the phone saved each time. */
async function type(start: PinLock, ...pins: string[]) {
  let now = start;
  let ok = false;
  for (const p of pins) ({ ok, lock: now } = await tryPin(now, p, hashOf, async (l) => void (now = l)));
  return { ok, lock: now };
}

describe('opening the app with a PIN', () => {
  test('the right PIN opens it and forgets earlier mistakes', async () => {
    const r = await type(lock, '1111', '2222', '2580');
    assert.deepEqual([r.ok, r.lock.wrong], [true, 0]);
  });

  test('after 5 wrong tries even the right PIN does not open it', async () => {
    const r = await type(lock, ...Array(MOST_WRONG_PINS).fill('0000'));
    assert.deepEqual([r.ok, triesLeft(r.lock)], [false, 0]);
    assert.equal((await type(r.lock, '2580')).ok, false);
  });

  test('a try is counted before the answer, so closing the app does not win more', async () => {
    const saved: number[] = [];
    await tryPin(lock, '2580', hashOf, async (l) => void saved.push(l.wrong));
    assert.deepEqual(saved, [1, 0]);
  });

  test('a short time away does not lock; a long one, or a clock put back, does', () => {
    assert.equal(awayTooLong(1000, 1000 + LOCK_AFTER_MS - 1), false);
    assert.equal(awayTooLong(1000, 1000 + LOCK_AFTER_MS), true);
    assert.equal(awayTooLong(1000, 0), true);
  });

  test('nothing saved means no PIN; something damaged stays locked until the password is typed', () => {
    assert.equal(readSaved(null), null);
    assert.deepEqual(readSaved(JSON.stringify(lock)), lock);
    assert.deepEqual(readSaved('{"kind":"declined"}'), { kind: 'declined' });
    for (const bad of ['', 'nonsense', '{}', '{"kind":"pin"}']) {
      const r = readSaved(bad);
      assert.ok(r?.kind === 'pin' && triesLeft(r) === 0);
    }
  });
});
