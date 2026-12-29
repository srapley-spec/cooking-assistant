import { isCooked } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { recipes } from '../../../../tests/fixtures/index.ts';
import { uncookedIn, withCooked } from './use-cooked.ts';

const ROAST = 'example-roast';
const BUTTER = 'example-butter';
const all = Object.keys(recipes);
const everyone = { recipes } as unknown as Catalogue;
const nobody = withCooked(everyone, all, false);
const cookedIn = ({ recipes: now }: Catalogue) =>
  Object.values(now)
    .filter(isCooked)
    .map(({ id }) => id)
    .toSorted();

test('cooking a dish cooks everything in it, and nothing else', () => {
  expect(cookedIn(nobody)).toEqual([]);
  expect(uncookedIn(nobody, ROAST).toSorted()).toEqual([BUTTER, ROAST]);
  expect(cookedIn(withCooked(nobody, uncookedIn(nobody, ROAST), true))).toEqual([BUTTER, ROAST]);
});

test('a part cooked before is not among what the dish marks, so undoing leaves it alone', () => {
  const before = withCooked(nobody, [BUTTER], true);
  const marked = uncookedIn(before, ROAST);
  expect(marked).toEqual([ROAST]);
  expect(withCooked(withCooked(before, marked, true), marked, false)).toEqual(before);
});
