/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { checkPin, checkStaff, formatPhone, isEasyPin, normalisePhone } from './staff.ts';

describe('normalisePhone', () => {
  test('accepts the ways people type a Nigerian mobile number', () => {
    assert.equal(normalisePhone('0803 555 1212'), '08035551212');
    assert.equal(normalisePhone('+234 803 555 1212'), '08035551212');
    assert.equal(normalisePhone('2348035551212'), '08035551212');
    assert.equal(normalisePhone('803-555-1212'), '08035551212');
    assert.equal(normalisePhone('0906 000 1111'), '09060001111');
  });

  test('refuses numbers that are too short, too long or not mobile', () => {
    assert.equal(normalisePhone('0803 555 121'), null);
    assert.equal(normalisePhone('0803 555 12123'), null);
    assert.equal(normalisePhone('0123 456 7890'), null);
    assert.equal(normalisePhone(''), null);
  });

  test('formats for display', () => {
    assert.equal(formatPhone('08035551212'), '0803 555 1212');
  });
});

describe('checkStaff', () => {
  const others = [
    { name: 'Ngozi', phone: '08031112222', active: true },
    { name: 'Amaka', phone: '08035551212', active: true },
    { name: 'Chidi', phone: '08039998888', active: false },
  ];

  test('a new salesperson with a phone number is fine', () => {
    assert.deepEqual(checkStaff({ name: 'Bisi', phone: '0802 444 5555', hasPin: false }, others), { ok: true, problems: {} });
  });

  test('a PIN alone is enough for a shared shop phone', () => {
    assert.equal(checkStaff({ name: 'Bisi', phone: '', hasPin: true }, others).ok, true);
  });

  test('needs a name', () => {
    assert.ok(checkStaff({ name: '  ', phone: '08024445555', hasPin: false }, others).problems['name-missing']);
  });

  test('two active people cannot share a name, but a past staff name can be reused', () => {
    assert.ok(checkStaff({ name: 'amaka ', phone: '', hasPin: true }, others).problems['name-taken']);
    assert.equal(checkStaff({ name: 'Chidi', phone: '', hasPin: true }, others).ok, true);
  });

  test('a phone number cannot belong to two people, even someone who has left', () => {
    assert.ok(checkStaff({ name: 'Bisi', phone: '+2348035551212', hasPin: false }, others).problems['phone-taken']);
    assert.ok(checkStaff({ name: 'Bisi', phone: '0803 999 8888', hasPin: false }, others).problems['phone-taken']);
  });

  test('a wrong phone number is caught', () => {
    assert.ok(checkStaff({ name: 'Bisi', phone: '0802 444', hasPin: true }, others).problems['phone-not-valid']);
  });

  test('needs a phone number or a PIN to get in', () => {
    assert.ok(checkStaff({ name: 'Bisi', phone: '', hasPin: false }, others).problems['no-way-in']);
  });
});

describe('checkPin', () => {
  test('four digits typed the same twice', () => {
    assert.equal(checkPin('4825', '4825'), null);
    assert.equal(checkPin('4825', '4826'), 'not-the-same');
    assert.equal(checkPin('482', '482'), 'not-4-digits');
    assert.equal(checkPin('48a5', '48a5'), 'not-4-digits');
  });

  test('refuses PINs anyone would guess first', () => {
    for (const pin of ['0000', '1111', '1234', '4321', '6789', '9876']) assert.ok(isEasyPin(pin), pin);
    for (const pin of ['1235', '2580', '1212', '4825']) assert.equal(isEasyPin(pin), false, pin);
    assert.equal(checkPin('1234', '1234'), 'too-easy');
  });
});
