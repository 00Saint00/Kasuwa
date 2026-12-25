/// <reference types="node" />
import assert from 'node:assert/strict';
import { beforeEach, describe, mock, test } from 'node:test';

import { applyRecords, recordKey, type ShopRecord, type SyncWho } from './sync.ts';
import { isRefusal, LOOK_BACK, syncRound, type FetchedRecord, type ServerError, type SyncMemory } from './syncRound.ts';
import type { ShopData } from './types';

const owner: SyncWho = { shopId: 's', personId: 'owner', isOwner: true };
const T0 = Date.parse('2026-12-25T10:00:00.000Z');
const stamp = (ms: number) => new Date(T0 + ms).toISOString();
const TROUBLE: ServerError = { code: '57014', message: 'canceling statement due to statement timeout' };
const REFUSED: ServerError = { code: 'P0001', message: 'Only the owner can cancel a sale' };
const NO_DATA: ServerError = { message: 'TypeError: Failed to fetch' };

const sale = (id: string, total = 1) => ({ id, staffId: 'owner', total, lines: [], payments: [], voided: false });
const theirs = (id: string, at: number, total = 1): FetchedRecord => ({ kind: 'sale', id, data: sale(id, total), deleted: false, updated_at: stamp(at) });

/** A phone and a pretend Supabase. `fail` decides what happens to each send. */
function phone(sales: ReturnType<typeof sale>[] = []) {
  const p = {
    data: { shop: { name: 'Test' }, sales } as unknown as ShopData,
    memory: { pushed: {}, pulledUpTo: null } as SyncMemory,
    refused: new Map<string, string>(),
    server: [] as FetchedRecord[],
    fetchError: null as ServerError | null,
    fail: (_records: ShopRecord[]): ServerError | null => null,
    sent: [] as string[],
    tries: 0,
    asked: [] as (string | null)[],
    applied: 0,
    clock: T0,
    ids: () => p.data.sales.map((s) => s.id).sort(),
    round: () => {
      p.sent = [];
      p.tries = 0;
      p.asked = [];
      p.applied = 0;
      return syncRound({
        who: owner,
        memory: p.memory,
        refused: p.refused,
        current: () => p.data,
        apply: (rows) => {
          p.applied += rows.length;
          p.data = applyRecords(p.data, rows);
        },
        now: () => p.clock,
        server: {
          fetch: async (from, limit) => {
            p.asked.push(from);
            if (p.fetchError) return { rows: [], error: p.fetchError };
            const rows = p.server
              .filter((r) => !from || Date.parse(r.updated_at) >= Date.parse(from))
              .sort((a, b) => Date.parse(a.updated_at) - Date.parse(b.updated_at));
            return { rows: rows.slice(0, limit), error: null };
          },
          send: async (records) => {
            p.tries += 1;
            const error = p.fail(records);
            if (!error) p.sent.push(...records.map(recordKey));
            return error;
          },
        },
      });
    },
  };
  return p;
}

beforeEach(() => {
  mock.restoreAll();
  mock.method(console, 'warn', () => {});
});

describe('sending: a record counts as sent only when Supabase has it', () => {
  test('a sale that hits passing trouble is not marked as sent, and goes next round', async () => {
    const p = phone([sale('a')]);
    p.fail = () => TROUBLE;
    const first = await p.round();
    assert.deepEqual(first.accepted, []);
    assert.equal(first.trouble?.code, '57014');
    assert.equal(p.memory.pushed['sale/a'], undefined);

    p.fail = () => null;
    const second = await p.round();
    assert.equal(second.trouble, null);
    assert.ok(p.sent.includes('sale/a'));
    await p.round();
    assert.deepEqual(p.sent, [], 'sent once, not again');
  });

  test('one sale in trouble does not stop the others', async () => {
    const p = phone([sale('a'), sale('b'), sale('c')]);
    p.fail = (records) => (records.some((r) => r.id === 'b') ? TROUBLE : null);
    const { accepted, trouble } = await p.round();
    assert.deepEqual(accepted.map(recordKey), ['shop/shop', 'sale/a', 'sale/c']);
    assert.ok(trouble);
    p.fail = () => null;
    await p.round();
    assert.deepEqual(p.sent, ['sale/b']);
  });

  test('losing data half way keeps what was sent and sends only the rest later', async () => {
    const p = phone(Array.from({ length: 250 }, (_, i) => sale(`s${i}`)));
    p.fail = () => (p.tries > 1 ? NO_DATA : null);
    const { accepted, trouble } = await p.round();
    assert.equal(accepted.length, 200);
    assert.ok(trouble);
    p.fail = () => null;
    await p.round();
    assert.equal(p.sent.length, 51); // the other 50 sales, and the shop's own details
  });

  test('when Supabase is down it stops asking instead of trying every record', async () => {
    const p = phone(Array.from({ length: 150 }, (_, i) => sale(`s${i}`)));
    p.fail = () => TROUBLE;
    await p.round();
    assert.ok(p.tries <= 4, `${p.tries} tries`);
  });

  test('a refused sale is never called sent, is not retried every round, and is tried again on reopening or after a change', async () => {
    const p = phone([sale('bad'), sale('good')]);
    p.fail = (records) => (records.some((r) => r.id === 'bad') ? REFUSED : null);
    const { accepted, trouble } = await p.round();
    assert.equal(trouble, null);
    assert.ok(!accepted.some((r) => r.id === 'bad'));
    assert.equal(p.memory.pushed['sale/bad'], undefined);
    await p.round();
    assert.equal(p.tries, 0);

    p.fail = () => null;
    p.refused = new Map(); // the app was closed and opened
    await p.round();
    assert.deepEqual(p.sent, ['sale/bad']);

    p.refused.set('sale/good', 'an older version');
    p.data = { ...p.data, sales: [sale('bad'), sale('good', 2)] as unknown as ShopData['sales'] };
    await p.round();
    assert.deepEqual(p.sent, ['sale/good']);
    assert.equal(p.refused.size, 0);
  });

  test('only a no to the record itself is a refusal; anything unknown is tried again', () => {
    for (const code of ['P0001', '42501', '23514', '22P02']) assert.ok(isRefusal({ code, message: '' }), code);
    for (const code of ['57014', '40P01', '53300', 'PGRST301', 'PGRST003', 'XX000', '', undefined]) assert.ok(!isRefusal({ code, message: '' }), String(code));
  });

  test('nothing is sent when fetching failed', async () => {
    const p = phone([sale('a')]);
    p.fetchError = NO_DATA;
    assert.ok((await p.round()).trouble);
    assert.equal(p.tries, 0);
    assert.equal(p.memory.pulledUpTo, null);
  });
});

describe("fetching: another phone's sale is never skipped", () => {
  test('a sale stamped earlier that lands after a newer one is still picked up', async () => {
    const p = phone();
    p.server = [theirs('new', 500)];
    await p.round();
    p.server.push(theirs('late', 400));
    p.clock += 60_000;
    await p.round();
    assert.deepEqual(p.ids(), ['late', 'new']);
  });

  test('it is still picked up when the app was closed in between', async () => {
    const p = phone();
    p.server = [theirs('new', 500)];
    await p.round();
    p.memory = JSON.parse(JSON.stringify(p.memory));
    p.server.push(theirs('late', 400));
    p.clock += 3 * 24 * 60 * 60_000;
    await p.round();
    assert.deepEqual(p.ids(), ['late', 'new']);
  });

  test('looking back stops once nothing late can turn up, and starts again after the next change', async () => {
    const p = phone();
    p.server = [theirs('a', 0)];
    await p.round();
    p.clock += LOOK_BACK;
    await p.round();
    assert.equal(p.asked[0], stamp(-LOOK_BACK));
    await p.round();
    assert.equal(p.asked[0], stamp(0), 'quiet shop: no looking back, so no wasted data');

    p.server.push(theirs('c', 200_000));
    await p.round();
    p.server.push(theirs('b', 199_000));
    await p.round();
    assert.deepEqual(p.ids(), ['a', 'b', 'c']);
  });

  test('a phone whose clock was turned back still settles', async () => {
    const p = phone();
    p.server = [theirs('a', 0)];
    await p.round();
    p.clock -= 10 * LOOK_BACK;
    await p.round();
    assert.ok(!p.memory.settled);
    p.clock += LOOK_BACK;
    await p.round();
    assert.ok(p.memory.settled);
  });

  test('fetching a record again changes nothing and does not undo an edit waiting to be sent', async () => {
    const p = phone();
    p.server = [theirs('a', 0), { ...theirs('gone', 1), deleted: true }];
    await p.round();
    await p.round();
    assert.equal(p.applied, 0);

    p.data = { ...p.data, sales: [sale('a', 9)] as unknown as ShopData['sales'] };
    p.fail = () => TROUBLE;
    await p.round();
    assert.equal((p.data.sales[0] as unknown as { total: number }).total, 9);
    p.fail = () => null;
    await p.round();
    assert.ok(p.sent.includes('sale/a'));
  });

  test('a change someone else made since then wins over the edit here', async () => {
    const p = phone();
    p.server = [theirs('a', 0)];
    await p.round();
    p.data = { ...p.data, sales: [sale('a', 9)] as unknown as ShopData['sales'] };
    p.server = [theirs('a', 5_000, 4)];
    await p.round();
    assert.equal((p.data.sales[0] as unknown as { total: number }).total, 4);
  });

  test('a shop with more than one page is fetched whole', async () => {
    const p = phone();
    p.server = Array.from({ length: 2300 }, (_, i) => theirs(`s${i}`, i));
    await p.round();
    assert.equal(p.ids().length, 2300);
  });
});
