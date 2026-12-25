import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { looksLikeEmail, passwordProblem } from './login.ts';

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
