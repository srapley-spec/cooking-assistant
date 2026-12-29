import { filingOf } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { categories, menu, recipes } from '../../../../tests/fixtures/index.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { withFiling } from './use-filing.ts';

const catalogue: Catalogue = {
  v: 1,
  recipes,
  menus: { [menu.id]: menu },
  cooks: [],
  categories,
};

test('a new name is on the recipe and on the lists at once, as the Worker will have it', () => {
  const now = withFiling(catalogue, 'example-soup', {
    typeOfMeal: ['dinner', 'Picnic'],
    timeOfYear: [],
  });
  expect(filingOf(now.recipes['example-soup'] ?? {})).toEqual({
    typeOfMeal: ['Dinner', 'Picnic'],
    timeOfYear: [],
  });
  expect(now.categories.typeOfMeal).toEqual([...categories.typeOfMeal, 'Picnic']);
  expect(now.recipes['example-roast']).toBe(recipes['example-roast']);
  expect(catalogue.recipes).toBe(recipes);
});

test('filing a recipe that is not here changes nothing', () => {
  expect(withFiling(catalogue, 'gone', { typeOfMeal: ['Dinner'], timeOfYear: [] })).toBe(catalogue);
});
