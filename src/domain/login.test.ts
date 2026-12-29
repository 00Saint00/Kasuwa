import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { loginFor, looksLikeEmail, passwordProblem, showLogin } from './login.ts';

describe('signing up with email and password', () => {
  test('an email address needs an @ and a dot after it', () => {
    assert.equal(looksLikeEmail('ngozi@gmail.com'), true);
    assert.equal(looksLikeEmail(' ngozi@gmail.com '), true);
    assert.equal(looksLikeEmail('ngozi@gmail'), false);
    assert.equal(looksLikeEmail('ngozi gmail.com'), false);
    assert.equal(looksLikeEmail('ngozi @gmail.com'), false);
  });

  test('a password is at least 8 long and not an easy one', () => {
    assert.equal(passwordProblem('shop2026lagos'), null);
    assert.match(passwordProblem('abc123')!, /At least 8/);
    assert.match(passwordProblem('aaaaaaaa')!, /too easy/);
    assert.match(passwordProblem('Password')!, /too easy/);
  });
});

describe('signing in with an email or a phone number', () => {
  test('however the number is typed, it is the same login', () => {
    for (const typed of ['0803 555 1212', '+234 803 555 1212', '08035551212', '803-555-1212']) {
      assert.deepEqual(loginFor(typed), { address: '08035551212@staff.sowona.invalid', phone: '08035551212' });
    }
    assert.equal(showLogin('08035551212@staff.sowona.invalid'), '0803 555 1212');
  });

  test('an email is used as it is, even one made of numbers', () => {
    assert.deepEqual(loginFor(' Ngozi@Gmail.com '), { address: 'ngozi@gmail.com', phone: null });
    assert.deepEqual(loginFor('08035551212@gmail.com'), { address: '08035551212@gmail.com', phone: null });
    assert.equal(showLogin('ngozi@gmail.com'), 'ngozi@gmail.com');
  });

  test('anything else is neither', () => {
    for (const typed of ['', 'ngozi', '0803 555', '12345678901']) assert.equal(loginFor(typed), null);
  });
});
