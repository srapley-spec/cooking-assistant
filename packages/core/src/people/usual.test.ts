import { expect, test } from 'vitest';
import householdJson from '../../../../tests/private-examples/household.json' with { type: 'json' };
import type { Household } from '../types.ts';
import { notCounted, usualTable, whoCounts } from './usual.ts';

const household = householdJson as Household;
const having = (id: string, more: Partial<Household['people'][number]>): Household => ({
  ...household,
  people: household.people.map((one) => (one.id === id ? { ...one, ...more } : one)),
});

test('somebody with a heart usually eats here, unless it says otherwise, and nobody else', () => {
  expect(usualTable(household)).toEqual({ ids: [], others: 0 });
  expect(usualTable(having('kit', { heart: {} })).ids).toEqual(['kit']);
  expect(usualTable(having('robin', { eatsHere: true })).ids).toEqual(['robin']);
  expect(usualTable(having('kit', { heart: {}, eatsHere: false })).ids).toEqual([]);
});

test('with nobody picked, whoever usually eats here counts, however many are said to be coming', () => {
  const home = having('kit', { heart: {} });
  const four = { ids: [], others: 4 };
  expect(whoCounts(home, null)).toEqual({ ids: ['kit'], others: 0 });
  expect(whoCounts(home, four)).toEqual({ ids: ['kit'], others: 3 });
  expect(whoCounts(home, { ids: [], others: 0 })).toEqual({ ids: ['kit'], others: 0 });
  expect(whoCounts(household, four)).toEqual(four);
  expect(whoCounts(home, { ids: ['robin'], others: 1 })).toEqual({ ids: ['robin'], others: 1 });
});

test('needs that do not count are named with whose they are', () => {
  const robin = { name: 'Robin', needs: ['No celery'] };
  const club = { name: 'Book club', needs: ['Vegetarian'] };
  expect(notCounted(household, { ids: [], others: 2 })).toEqual([robin, club]);
  // Kit is in the book club, so its need counts when Kit eats.
  expect(notCounted(household, { ids: ['kit'], others: 0 })).toEqual([robin]);
  expect(notCounted(household, { ids: ['robin', 'book-club'], others: 0 })).toEqual([]);
});
