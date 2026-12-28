import { expect, test } from 'vitest';
import { isFiltering, readFilters, recipesPath } from './filters.ts';

test('what the address says is what is shown, and back again', () => {
  const path = recipesPath({ view: 'parts', text: 'a & b', typeOfMeal: 'Lunch', open: 'x' });
  const { search } = new URL(path, 'https://example.test');
  expect(readFilters(search)).toMatchObject({
    view: 'parts',
    text: 'a & b',
    typeOfMeal: 'Lunch',
    open: 'x',
  });
});

test('with nothing chosen the address is plain, and a view nobody knows is the usual one', () => {
  expect(recipesPath({ view: 'menus', text: '' })).toBe('/recipes/');
  expect(readFilters('?view=other').view).toBe('menus');
});

test('spaces alone are not a search', () => {
  expect(isFiltering({ text: '  ' })).toBe(false);
  expect(isFiltering({ timeOfYear: 'Winter' })).toBe(true);
});
