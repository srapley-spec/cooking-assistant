import type { StoredFrozenThing } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { askFor, ideasLink } from './ideas-for.ts';

const leeks: StoredFrozenThing = {
  ...{ id: 'a1', revision: 1, name: 'Leeks', amount: { quantity: 500, unit: 'g' } },
  ...{ place: 'Top drawer', kind: 'fruit-and-vegetables', frozen: null, bestBefore: null },
  unsure: false,
};

test('the question names it, and says how much there is unless a meal is keeping some', () => {
  expect(askFor(leeks)).toBe('Leeks to use up from the freezer, 500g.');
  expect(askFor({ ...leeks, amount: null })).toBe('Leeks to use up from the freezer.');
  const meal = { plan: 'p', name: '', date: '2031-01-05', quantity: 200, unit: 'g' };
  expect(askFor({ ...leeks, keptFor: [meal] })).toBe('Leeks to use up from the freezer.');
});

test('ideas are offered for something to cook with, and its name is not in the address', () => {
  expect(ideasLink(leeks)).toBe('/new-recipe/?freezer=a1');
  expect(ideasLink({ ...leeks, unsure: true })).toBeNull();
  expect(ideasLink({ ...leeks, kind: 'cooked-meal' })).toBeNull();
});
