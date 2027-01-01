import { expect, test } from 'vitest';
import type { Recipe } from '@cooking-assistant/core';
import { cookies } from '../test/drafts.ts';
import { flagsAfter, newGaps } from './draft-flags.ts';

const home = {
  isOurKitchen: true,
  equipment: [{ id: 'example-oven', label: 'Example oven', modes: ['fan', 'grill'] }],
};
const KNOWN = { foodSafety: undefined, home };

const nuts = (item: string): Recipe => ({
  ...cookies,
  ingredients: [...cookies.ingredients, { id: 'nuts', item, quantity: 50, unit: 'g' }],
});
const content = (recipe: Recipe) => ({ recipe, parts: [] });
const chopped = content(nuts('nuts, finely chopped'));
/** What the app itself marks on it. */
const marked = flagsAfter([], { before: content(cookies), after: chopped }, KNOWN);

test('a mark goes once the app can see that it is put right', () => {
  expect(marked).toHaveLength(1);
  expect(flagsAfter(marked, { before: chopped, after: content(nuts('nuts')) }, KNOWN)).toEqual([]);
});

test('a mark that is still true is there once, and one a person never saw is not brought up', () => {
  const after = content({ ...nuts('nuts, finely chopped'), name: 'Nutty cookies' });
  expect(flagsAfter(marked, { before: chopped, after }, KNOWN)).toEqual(marked);
  expect(flagsAfter([], { before: chopped, after }, KNOWN)).toEqual([]);
});

const withBaking = (...texts: string[]) =>
  content({
    ...cookies,
    steps: texts.map((text) => ({ id: text.toLowerCase(), text, kind: 'fixed', minutes: 10 })),
  });

test('a change is asked what to cook in only for the steps it brings in', () => {
  const change = { before: withBaking('Bake.'), after: withBaking('Grill.', 'Bake.') };
  expect(newGaps(change, home)).toMatchObject([{ path: 'recipe/steps/0' }]);
  expect(flagsAfter([], change, KNOWN)).toMatchObject([{ path: 'recipe/steps/grill.' }]);
  expect(newGaps({ before: change.after, after: change.before }, home)).toEqual([]);
});
