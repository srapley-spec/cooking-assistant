import { expect, test } from 'vitest';
import type { Recipe } from '@cooking-assistant/core';
import { cookies } from '../test/drafts.ts';
import { flagsAfter } from './draft-flags.ts';

const nuts = (item: string): Recipe => ({
  ...cookies,
  ingredients: [...cookies.ingredients, { id: 'nuts', item, quantity: 50, unit: 'g' }],
});
const content = (recipe: Recipe) => ({ recipe, parts: [] });
const chopped = content(nuts('nuts, finely chopped'));
/** What the app itself marks on it. */
const marked = flagsAfter([], { before: content(cookies), after: chopped }, undefined);

test('a mark goes once the app can see that it is put right', () => {
  expect(marked).toHaveLength(1);
  expect(flagsAfter(marked, { before: chopped, after: content(nuts('nuts')) }, undefined)).toEqual(
    [],
  );
});

test('a mark that is still true is there once, and one a person never saw is not brought up', () => {
  const after = content({ ...nuts('nuts, finely chopped'), name: 'Nutty cookies' });
  expect(flagsAfter(marked, { before: chopped, after }, undefined)).toEqual(marked);
  expect(flagsAfter([], { before: chopped, after }, undefined)).toEqual([]);
});
