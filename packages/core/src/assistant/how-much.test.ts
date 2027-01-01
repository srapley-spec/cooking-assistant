import { expect, test } from 'vitest';
import { recipe, timer } from '../../../../tests/fixtures/invent.ts';
import { omit } from '../lookup.ts';
import { howMuchProblems, type HowMuchWanted } from './how-much.ts';

const loaf = recipe('loaf', [timer('bake', 60)], {
  ...{ serves: 10, keyIngredient: 'bananas', fixedAmounts: true },
  ingredients: [
    { id: 'flour', item: 'plain flour', quantity: 300, unit: 'g' },
    { id: 'bananas', item: 'Very ripe bananas', quantity: 5 },
  ],
});
const five: HowMuchWanted = { by: 'ingredient', item: 'bananas', quantity: 5 };
const paths = (...sent: Parameters<typeof howMuchProblems>) =>
  howMuchProblems(...sent).map(({ path }) => path);

test('a recipe that uses what the person has is right, one banana or many', () => {
  expect(howMuchProblems(loaf, five)).toEqual([]);
  expect(howMuchProblems(loaf, { ...five, item: 'one old Banana' })).toEqual([]);
});

test('another amount, another unit or another ingredient is sent back', () => {
  expect(howMuchProblems(loaf, { ...five, quantity: 3 })).toEqual([
    {
      path: 'ingredients/bananas',
      message: 'it has to be exactly 3, with everything else to match',
    },
  ]);
  expect(paths(loaf, { ...five, unit: 'g' })).toEqual(['ingredients/bananas']);
  expect(paths(loaf, { ...five, item: 'plums' })).toEqual(['keyIngredient']);
  expect(paths({ ...loaf, keyIngredient: 'flour' }, five)).toEqual(['keyIngredient']);
});

test('a recipe that names no key, or whose amounts could still change, is sent back', () => {
  const silent = omit(loaf, ['keyIngredient', 'fixedAmounts']);
  expect(paths(silent, five)).toEqual(['keyIngredient', 'fixedAmounts']);
});

test('made for people, it serves exactly that many', () => {
  expect(paths(loaf, { by: 'people', people: 4 })).toEqual(['serves']);
  expect(paths(loaf, { by: 'people', people: 10 })).toEqual([]);
});

test('1.5 kg and 1500 g are the same amount, and 1.5 g is not', () => {
  const beef = { id: 'beef', item: 'beef', quantity: 1500, unit: 'g' };
  const stew = { ...loaf, keyIngredient: 'beef', ingredients: [beef] };
  const have = { by: 'ingredient' as const, item: 'beef', quantity: 1.5 };
  expect(paths(stew, { ...have, unit: 'kg' })).toEqual([]);
  expect(paths(stew, { ...have, unit: 'g' })).toEqual(['ingredients/beef']);
  expect(paths(stew, { ...have, unit: 'l' })).toEqual(['ingredients/beef']);
});
