import { expect, test } from 'vitest';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { recipes } from '../../../../tests/fixtures/index.ts';
import { withCooked } from './use-cooked.ts';

test('cooking a dish cooks everything in it, and nothing else', () => {
  const madeUp = Object.fromEntries(
    Object.values(recipes).map((recipe) => [recipe.id, { ...recipe, untested: true as const }]),
  );
  const { recipes: after } = withCooked(
    { recipes: madeUp } as unknown as Catalogue,
    'example-roast',
  );
  const cooked = Object.values(after).filter(({ untested }) => !untested);
  expect(cooked.map(({ id }) => id).toSorted()).toEqual(['example-butter', 'example-roast']);
});
