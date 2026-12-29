/**
 * Runs the real migrations in a small Postgres (PGlite) and tries each rule as a real signed-in person would.
 * Supabase's own parts (auth.users, auth.uid(), the anon and authenticated roles) are stood in for below.
 */
/// <reference types="node" />
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { before, beforeEach, describe, test } from 'node:test';

import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const folder = new URL('../migrations/', import.meta.url);
const NGOZI = '00000000-0000-0000-0000-000000000001';
const AMAKA = '00000000-0000-0000-0000-000000000002';
const BISI = '00000000-0000-0000-0000-000000000003';
const NEW_LOGIN = '00000000-0000-0000-0000-000000000004';

let db: PGlite;
let shop: string;

/** Runs one statement as a signed-in person, with the safety rules on. */
async function as<T = Record<string, unknown>>(user: string, sql: string, params: unknown[] = []): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [user]);
    await tx.exec('set local role authenticated');
    return (await tx.query<T>(sql, params)).rows;
  });
}

const save = (user: string, kind: string, id: string, data: object) =>
  as(
    user,
    `insert into public.shop_records (shop_id, kind, id, data, deleted) values ($1, $2, $3, $4, false)
     on conflict (shop_id, kind, id) do update set data = excluded.data, deleted = false`,
    [shop, kind, id, JSON.stringify(data)],
  );
const seen = async (user: string) =>
  (await as<{ k: string }>(user, `select kind || '/' || id as k from public.shop_records where shop_id = $1 order by 1`, [shop])).map((r) => r.k);
const myShop = async (user: string) => (await as(user, 'select * from public.my_shop()'))[0];
const person = (id: string, more: object = {}) => save(NGOZI, 'person', id, { id, name: id, role: 'salesperson', active: true, ...more });
const invite = async (id: string) => (await as<{ c: string }>(NGOZI, 'select public.create_invite($1, $2) as c', [shop, id]))[0].c;
const join = async (user: string, id: string) => as(user, 'select public.join_shop($1)', [await invite(id)]);

const at = '2026-12-28T09:00:00.000Z';
const sale = (staffId: string, more: object = {}) => ({ staffId, at, lines: [{ itemId: 'milo', qty: 2 }], voided: false, ...more });

before(async () => {
  db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema extensions;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public, extensions to anon, authenticated, service_role;
    grant execute on all functions in schema auth to authenticated;
  `);
  for (const f of readdirSync(folder).sort()) {
    // The nightly clean-up needs pg_cron, which only Supabase has.
    const sql = readFileSync(new URL(f, folder), 'utf8').replace(/create extension if not exists pg_cron;|select cron\.schedule\(.*\);/g, '');
    await db.exec(sql);
  }
});

beforeEach(async () => {
  await db.exec('delete from auth.users');
  await db.query('insert into auth.users (id) select unnest($1::uuid[])', [[NGOZI, AMAKA, BISI, NEW_LOGIN]]);
  shop = (await as<{ id: string }>(NGOZI, `select public.create_shop('Ngozi Stores', 'owner') as id`))[0].id;
  await person('amaka');
  await person('bisi', { role: 'manager' });
  await join(AMAKA, 'amaka');
  await join(BISI, 'bisi');
  await save(NGOZI, 'item', 'milo', { name: 'Milo' });
  await save(NGOZI, 'batch', 'b-owner', { itemId: 'milo', pieces: 40, totalCost: 9200, byId: 'owner', at });
  await save(NGOZI, 'expense', 'rent', { amount: 500 });
  await save(NGOZI, 'sale', 's-owner', sale('owner'));
  await save(AMAKA, 'sale', 's-amaka', sale('amaka'));
});

describe('removing staff', () => {
  test('someone turned off can no longer read or write anything', async () => {
    assert.ok((await seen(AMAKA)).includes('sale/s-amaka'));
    await person('amaka', { active: false });
    assert.deepEqual(await seen(AMAKA), []);
    await assert.rejects(save(AMAKA, 'sale', 's-late', sale('amaka')), /row-level security/);
    await assert.rejects(save(AMAKA, 'sale', 's-amaka', sale('amaka', { note: 'x' })), /row-level security/);
    assert.deepEqual(await as(AMAKA, 'select * from public.shop_stock($1)', [shop]), []);
    assert.deepEqual(await as(AMAKA, 'select * from public.shop_members'), await as(AMAKA, 'select * from public.shop_members where user_id = $1', [AMAKA]));
  });

  test('the app is told, and bringing them back lets them in again', async () => {
    await person('amaka', { active: false });
    assert.equal((await myShop(AMAKA)).active, false);
    await person('amaka');
    assert.equal((await myShop(AMAKA)).active, true);
    assert.ok((await seen(AMAKA)).includes('sale/s-amaka'));
  });

  test('a removed person can neither turn themselves back on nor use an old code', async () => {
    const code = await invite('amaka');
    await person('amaka', { active: false });
    await assert.rejects(save(AMAKA, 'person', 'amaka', { active: true }), /row-level security/);
    await assert.rejects(as(AMAKA, 'update public.shop_members set active = true'), /permission denied/);
    await assert.rejects(as(AMAKA, 'select public.join_shop($1)', [code]), /turned off your access/);
  });

  test('a new code moves a person to a new login and the old login stops working', async () => {
    await join(NEW_LOGIN, 'amaka');
    assert.ok((await seen(NEW_LOGIN)).includes('sale/s-amaka'));
    assert.deepEqual(await seen(AMAKA), []);
  });

  test('the owner cannot lose the shop by typing a staff code, or by a wrong staff record', async () => {
    await assert.rejects(join(NGOZI, 'amaka'), /You own this shop/);
    await save(NGOZI, 'person', 'owner', { role: 'salesperson', active: false });
    assert.equal((await myShop(NGOZI)).role, 'owner');
  });
});

describe('salesperson', () => {
  test('sees only their own sales and no money records', async () => {
    const list = await seen(AMAKA);
    assert.ok(list.includes('item/milo'));
    for (const k of ['sale/s-owner', 'batch/b-owner', 'expense/rent']) assert.ok(!list.includes(k), k);
  });

  test('cannot touch stock, staff or decide a count', async () => {
    await assert.rejects(save(AMAKA, 'item', 'milo', { name: 'x' }), /row-level security/);
    await assert.rejects(save(AMAKA, 'batch', 'b', { byId: 'amaka' }), /row-level security/);
    await assert.rejects(save(AMAKA, 'person', 'amaka', { role: 'manager', canSeeMoney: true }), /row-level security/);
    await assert.rejects(save(AMAKA, 'staff_count', 'c', { byId: 'amaka', status: 'accepted' }), /owner or a manager/);
  });
});

describe('manager', () => {
  test('adds stock and prices, but sees no costs except the ones they typed', async () => {
    assert.equal((await myShop(BISI)).role, 'manager');
    await save(BISI, 'item', 'milo', { name: 'Milo', sellingPrice: 300 });
    await save(BISI, 'family', 'f', { name: 'Milo' });
    await save(BISI, 'batch', 'b-bisi', { itemId: 'milo', pieces: 10, totalCost: 100, byId: 'bisi', at });
    await save(BISI, 'price_change', 'p', { byId: 'bisi' });
    const list = await seen(BISI);
    assert.ok(list.includes('batch/b-bisi'));
    for (const k of ['batch/b-owner', 'expense/rent', 'sale/s-owner', 'sale/s-amaka']) assert.ok(!list.includes(k), k);
    assert.equal(Number((await as(BISI, 'select pieces from public.shop_stock($1)', [shop]))[0].pieces), 46);
  });

  test('sees money and every sale only when the owner allows it', async () => {
    await person('bisi', { role: 'manager', canSeeMoney: true });
    assert.equal((await myShop(BISI)).sees_money, true);
    const list = await seen(BISI);
    for (const k of ['batch/b-owner', 'expense/rent', 'sale/s-owner', 'sale/s-amaka']) assert.ok(list.includes(k), k);
    await person('bisi', { role: 'salesperson', canSeeMoney: true });
    assert.ok(!(await seen(BISI)).includes('expense/rent'), 'a salesperson never sees money');
  });

  test('decides on staff counts and does stock checks', async () => {
    await save(AMAKA, 'staff_count', 'c', { byId: 'amaka', status: 'waiting' });
    await save(BISI, 'staff_count', 'c', { byId: 'amaka', status: 'accepted' });
    await save(BISI, 'stock_check', 'k', { byId: 'bisi', rows: [] });
    await assert.rejects(save(BISI, 'stock_check', 'k', { byId: 'bisi', rows: [1] }), /Only the owner/);
    await assert.rejects(save(BISI, 'stock_check', 'k2', { byId: 'bisi', rows: [{ unitCost: 5 }] }), /Buying prices/);
  });

  test('cannot do what stays with the owner', async () => {
    await person('bisi', { role: 'manager', canSeeMoney: true });
    await assert.rejects(save(BISI, 'person', 'bisi', { role: 'manager' }), /row-level security/);
    await assert.rejects(save(BISI, 'sale', 's-amaka', sale('amaka', { voided: true })), /Only the owner can cancel/);
    await assert.rejects(save(BISI, 'sale', 's-amaka', sale('amaka', { note: 'x' })), /row-level security/);
    await assert.rejects(save(BISI, 'sale', 's-b', sale('bisi', { voided: true })), /Only the owner can cancel/);
    await assert.rejects(save(BISI, 'expense', 'e', { amount: 1 }), /row-level security/);
    await assert.rejects(save(BISI, 'batch', 'b', { byId: 'owner' }), /row-level security/);
    await assert.rejects(save(BISI, 'handover', 'h', { staffId: 'bisi', at, decision: 'accepted' }), /Only the owner can accept/);
    await assert.rejects(as(BISI, 'select public.create_invite($1, $2)', [shop, 'x']), /Only the owner can add staff/);
  });
});

test('a closed shop is closed to staff and managers', async () => {
  await as(NGOZI, `select public.delete_my_account('Ngozi Stores')`);
  assert.deepEqual(await seen(AMAKA), []);
  assert.deepEqual(await seen(BISI), []);
  const mine = await myShop(AMAKA);
  assert.ok(mine.closed_at);
  assert.equal(mine.active, true);
});

/* ---------- Staff who join with a phone number ---------- */

type Answer = { ok: boolean; message?: string; existing?: boolean };
let staffJoin: (body: unknown, admin: unknown) => Promise<Answer>;

/** The real Edge Function, without the line that only Supabase understands. */
before(async () => {
  const source = readFileSync(new URL('../functions/staff-join/index.ts', import.meta.url), 'utf8')
    .replace(/import \{ withSupabase \}.*\n/, 'const withSupabase = (_: unknown, f: unknown) => f;\n');
  ({ staffJoin } = await import(`data:text/javascript,${encodeURIComponent(stripTypeScriptTypes(source))}`));
});

/** Stands in for Supabase's secret-key client: same calls, on the test database. Keeps each login's password. */
const passwords = new Map<string, string>();
const admin = {
  rpc: async (_: string, a: { join_code: string; login: string }) => ({
    data: await db.transaction(async (tx) => {
      await tx.exec('set local role service_role');
      return (await tx.query('select * from public.phone_join_check($1, $2)', [a.join_code, a.login])).rows;
    }),
    error: null,
  }),
  auth: {
    admin: {
      deleteUser: async (id: string) => {
        await db.query('delete from auth.users where id = $1', [id]);
        return { error: null };
      },
      createUser: async (u: { email: string; password: string }) => {
        await db.query('insert into auth.users (email) values ($1)', [u.email]);
        passwords.set(u.email, u.password);
        return { error: null };
      },
    },
  },
};

const PHONE = '08035551212';
const address = (phone: string) => `${phone}@staff.sowona.invalid`;
const loginId = async (phone: string) =>
  (await db.query<{ id: string }>('select id from auth.users where email = $1', [address(phone)])).rows[0]?.id;
const ask = (code: string, phone = PHONE, password = 'first-pass-1') => staffJoin({ code, phone, name: 'Amaka', password }, admin);
/** What the app does: ask for the login, sign in with it, then use the code. */
async function joinByPhone(code: string, phone = PHONE, password = 'first-pass-1') {
  const r = await ask(code, phone, password);
  assert.deepEqual(r, { ok: true });
  const id = await loginId(phone);
  await as(id, 'select public.join_shop($1)', [code]);
  return id;
}

/** A second shop, owned by someone else, with its own code for its own member of staff. */
async function otherShopCode() {
  const [{ id }] = await as<{ id: string }>(NEW_LOGIN, `select public.create_shop('Other Shop', 'owner') as id`);
  return (await as<{ code: string }>(NEW_LOGIN, `select public.create_invite($1, 'someone') as code`, [id]))[0].code;
}

describe('joining with a phone number', () => {
  test('the owner\'s code and a number are enough, and they see only what a salesperson should', async () => {
    const id = await joinByPhone(await invite('amaka'));
    assert.equal((await myShop(id)).person_id, 'amaka');
    assert.ok((await seen(id)).includes('sale/s-amaka'));
    assert.ok(!(await seen(id)).includes('sale/s-owner'));
  });

  test('no login is made without a good code, number, name and password', async () => {
    const used = await invite('amaka');
    await joinByPhone(used);
    const run_out = await invite('amaka');
    await db.query(`update public.shop_invites set expires_at = now() - interval '1 minute' where code = $1`, [run_out]);
    for (const code of ['WRONGCDE', '', used, run_out]) assert.match((await ask(code, '08024445555')).message!, /wrong or has run out/);

    const code = await invite('amaka');
    assert.match((await ask(code, '12345')).message!, /phone number/);
    assert.match((await ask(code, '08024445555', 'short')).message!, /password/);
    assert.match((await staffJoin({ code, phone: '08024445555', password: 'first-pass-1' }, admin)).message!, /name/);
    assert.equal((await staffJoin(null, admin)).ok, false);
    assert.equal(await loginId('08024445555'), undefined);
  });

  test('forgotten password: a new code makes the login again and the old one stops working', async () => {
    const before = await joinByPhone(await invite('amaka'));
    const after = await joinByPhone(await invite('amaka'), PHONE, 'second-pass-2');
    assert.notEqual(after, before);
    assert.equal(passwords.get(address(PHONE)), 'second-pass-2');
    assert.deepEqual(await seen(before), []);
    assert.ok((await seen(after)).includes('sale/s-amaka'));
  });

  test('another shop\'s code can never change or remove a login', async () => {
    const amaka = await joinByPhone(await invite('amaka'));
    assert.deepEqual(await ask(await otherShopCode(), PHONE, 'attacker-pass'), { ok: true, existing: true });
    assert.equal(await loginId(PHONE), amaka);
    assert.equal(passwords.get(address(PHONE)), 'first-pass-1');
  });

  test('a login someone made first, without joining, is wiped when the real person joins', async () => {
    assert.deepEqual(await ask(await otherShopCode(), PHONE, 'attacker-pass'), { ok: true });
    const attacker = await loginId(PHONE);
    const amaka = await joinByPhone(await invite('amaka'));
    assert.notEqual(amaka, attacker);
    assert.deepEqual(await seen(attacker!), []);
    assert.equal(passwords.get(address(PHONE)), 'first-pass-1');
  });

  test('one member of staff cannot knock out another by typing their number', async () => {
    const amaka = await joinByPhone(await invite('amaka'));
    assert.match((await ask(await invite('bisi'))).message!, /Someone else in this shop/);
    assert.equal(await loginId(PHONE), amaka);
  });

  test('someone who left and was added again can use the same number', async () => {
    await joinByPhone(await invite('amaka'));
    await person('amaka', { active: false });
    await person('amaka-2');
    assert.equal((await myShop(await joinByPhone(await invite('amaka-2')))).person_id, 'amaka-2');
  });

  test('an owner\'s own login is never replaced', async () => {
    await db.query('update auth.users set email = $1 where id = $2', [address(PHONE), NGOZI]);
    assert.deepEqual(await ask(await invite('amaka')), { ok: true, existing: true });
    assert.equal(await loginId(PHONE), NGOZI);
  });

  test('a person who is turned off cannot get back in with a code', async () => {
    const code = await invite('amaka');
    await person('amaka', { active: false });
    assert.match((await ask(code)).message!, /turned off your access/);
    assert.equal(await loginId(PHONE), undefined);
  });

  test('the app itself can never ask about a number', async () => {
    const code = await invite('amaka');
    await assert.rejects(as(AMAKA, 'select * from public.phone_join_check($1, $2)', [code, address(PHONE)]), /permission denied/);
    await assert.rejects(
      db.transaction(async (tx) => {
        await tx.exec('set local role anon');
        await tx.query('select * from public.phone_join_check($1, $2)', [code, address(PHONE)]);
      }),
      /permission denied/,
    );
  });

  test('the owner sees who signs in with which number; nobody else does', async () => {
    const amaka = await joinByPhone(await invite('amaka'));
    const list = await as<{ person_id: string; phone: string | null }>(NGOZI, 'select * from public.staff_logins($1)', [shop]);
    assert.deepEqual(list.map((r) => [r.person_id, r.phone]).sort(), [['amaka', PHONE], ['bisi', null]]);
    for (const who of [amaka, BISI, NEW_LOGIN]) assert.deepEqual(await as(who, 'select * from public.staff_logins($1)', [shop]), []);
  });
});
