/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { checkNewProduct, checkProductEdit, guessFamily, suggestFamily, variantNameFor } from './product.ts';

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
  });

  test('no family is allowed: it saves into Other', () => {
    const r = checkNewProduct({ name: 'Rice 5kg', familyId: null, packWord: 'bag', piecesPerPack: 1 }, shop);
    assert.equal(r.ok, true);
    assert.equal(r.variantName, 'Rice 5kg');
    const withOther = { families: [...families, { id: 'other', name: 'Other' }], items: [{ id: 'rice', familyId: 'other', name: 'Rice 5kg' }] };
    assert.equal(checkNewProduct({ name: 'rice 5KG', familyId: null, packWord: 'bag', piecesPerPack: 1 }, withOther).problem, 'already-in-stock');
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

  test('family guessing: start, anywhere in the name, then from similar products', () => {
    const fams = [...families, { id: 'peak', name: 'Peak' }];
    const its = [...items, { id: 'peak-tin', familyId: 'peak', name: 'Milk Tin 400g' }];
    assert.deepEqual(suggestFamily('Indomie Chicken', fams, its), { kind: 'existing', family: fams[0], how: 'start' });
    assert.deepEqual(suggestFamily('Chicken Indomie noodles', fams, its), { kind: 'existing', family: fams[0], how: 'inside' });
    assert.deepEqual(suggestFamily('chicken noodles 120g', fams, its), { kind: 'existing', family: fams[0], how: 'products' });
    assert.deepEqual(suggestFamily('milk sachet', fams, its), { kind: 'existing', family: fams[2], how: 'products' });
  });

  test('family guessing: sizes do not count, and with no match the first word is a new family', () => {
    assert.equal(suggestFamily('70g', families, items), undefined);
    assert.deepEqual(suggestFamily('Titus sardine 125g', families, items), { kind: 'new', name: 'Titus' });
    assert.equal(suggestFamily('  ', families, items), undefined);
    // "Chicken" in two families is no help.
    const two = [...items, { id: 'x', familyId: 'golden-penny', name: 'Chicken Spice' }];
    assert.deepEqual(suggestFamily('Chicken Wings', families, two), { kind: 'new', name: 'Chicken' });
  });
});

describe('editing a product', () => {
  const shop = {
    families: [
      { id: 'f1', name: 'Indomie' },
      { id: 'f2', name: 'Peak' },
    ],
    items: [
      { id: 'a', familyId: 'f1', name: 'Chicken 70g' },
      { id: 'b', familyId: 'f1', name: 'Onion 70g' },
    ],
  };

  test('keeping its own name is fine', () => {
    assert.equal(checkProductEdit('a', { name: 'Chicken 70g', familyId: 'f1', piecesPerPack: 40 }, shop).ok, true);
  });

  test('taking the name of another product in the family is stopped', () => {
    const check = checkProductEdit('a', { name: 'onion 70g', familyId: 'f1', piecesPerPack: 40 }, shop);
    assert.equal(check.problem, 'already-in-stock');
    assert.equal(check.duplicateOf, 'b');
  });

  test('the family typed in front is taken off, and a blank name or 0 pieces is stopped', () => {
    assert.equal(checkProductEdit('a', { name: 'Indomie Chicken 120g', familyId: 'f1', piecesPerPack: 40 }, shop).variantName, 'Chicken 120g');
    assert.equal(checkProductEdit('a', { name: '  ', familyId: 'f1', piecesPerPack: 40 }, shop).problem, 'no-name');
    assert.equal(checkProductEdit('a', { name: 'Chicken 70g', familyId: 'f1', piecesPerPack: 0 }, shop).problem, 'pieces');
  });

  test('the same name in another family is allowed', () => {
    assert.equal(checkProductEdit('a', { name: 'Onion 70g', familyId: 'f2', piecesPerPack: 40 }, shop).ok, true);
  });
});
