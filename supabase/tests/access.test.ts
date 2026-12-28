/**
 * Runs the real migrations in a small Postgres (PGlite) and tries each rule as a real signed-in person would.
 * Supabase's own parts (auth.users, auth.uid(), the anon and authenticated roles) are stood in for below.
 */
/// <reference types="node" />
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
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
    create role anon; create role authenticated;
    create schema auth; create schema extensions;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public, extensions to anon, authenticated;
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
  await db.query('insert into auth.users select unnest($1::uuid[])', [[NGOZI, AMAKA, BISI, NEW_LOGIN]]);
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
