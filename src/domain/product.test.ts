/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { checkNewProduct, guessFamily, variantNameFor } from './product.ts';

const families = [
  { id: 'indomie', name: 'Indomie' },
  { id: 'golden-penny', name: 'Golden Penny' },
];
const items = [{ id: 'indomie-chicken', familyId: 'indomie', name: 'Chicken 70g' }];
const shop = { families, items };

describe('adding a new product (screen 13)', () => {
  test('"Golden Penny Semovita 2kg" guesses the Golden Penny family and saves "Semovita 2kg"', () => {
    assert.equal(guessFamily('Golden Penny Semovita 2kg', families)?.id, 'golden-penny');
    const r = checkNewProduct({ name: 'Golden Penny Semovita 2kg', familyId: 'golden-penny', packWord: 'bag', piecesPerPack: 1 }, shop);
    assert.equal(r.ok, true);
    assert.equal(r.variantName, 'Semovita 2kg');
  });

  test('a name with no family in front is kept as typed', () => {
    assert.equal(variantNameFor('Semovita 2kg', 'Golden Penny'), 'Semovita 2kg');
    assert.equal(variantNameFor('Indomie', 'Indomie'), 'Indomie');
  });

  test('a name and a family are needed', () => {
    assert.equal(checkNewProduct({ name: '  ', familyId: 'indomie', packWord: 'carton', piecesPerPack: 40 }, shop).problem, 'no-name');
    assert.equal(checkNewProduct({ name: 'Rice 5kg', familyId: null, packWord: 'bag', piecesPerPack: 1 }, shop).problem, 'no-family');
  });

  test('a new family that already exists is used instead of making a twin', () => {
    const r = checkNewProduct({ name: 'Super Pack', familyId: null, newFamily: 'indomie', packWord: 'carton', piecesPerPack: 40 }, shop);
    assert.equal(r.existingFamilyId, 'indomie');
    assert.equal(r.ok, true);
  });

  test('the same product twice is caught, so they add stock to it instead', () => {
    const r = checkNewProduct({ name: 'Indomie chicken 70G', familyId: 'indomie', packWord: 'carton', piecesPerPack: 40 }, shop);
    assert.equal(r.problem, 'already-in-stock');
    assert.equal(r.duplicateOf, 'indomie-chicken');
  });

  test('pieces per pack must be a whole number from 1', () => {
    assert.equal(checkNewProduct({ name: 'Rice 5kg', familyId: 'golden-penny', packWord: 'bag', piecesPerPack: 0 }, shop).problem, 'pieces');
  });
});
