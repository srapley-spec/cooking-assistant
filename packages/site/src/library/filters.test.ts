import { expect, test } from 'vitest';
import {
  isFiltering,
  isRarerChosen,
  layoutShown,
  readFilters,
  recipesPath,
  startAgain,
} from './filters.ts';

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
  expect(recipesPath({ view: 'recipes', text: '' })).toBe('/recipes/');
  expect(readFilters('?view=other').view).toBe('recipes');
});

test('cooked, not cooked and neither are three different addresses', () => {
  const back = (cooked?: boolean) => {
    const { search } = new URL(recipesPath({ cooked }), 'https://example.test');
    return readFilters(search).cooked;
  };
  expect([back(true), back(false), back()]).toEqual([true, false, undefined]);
  expect(readFilters('?cooked=other').cooked).toBeUndefined();
});

test('spaces alone are not a search', () => {
  expect(isFiltering({ text: '  ' })).toBe(false);
  expect(isFiltering({ timeOfYear: 'Winter' })).toBe(true);
});

test('the address says list or cards only once one is chosen, and a layout nobody knows is none', () => {
  expect(recipesPath({ view: 'recipes' })).toBe('/recipes/');
  expect(recipesPath({ view: 'recipes', layout: 'cards', open: 'x' })).toBe(
    '/recipes/?as=cards&open=x',
  );
  expect(readFilters('?as=cards').layout).toBe('cards');
  expect(readFilters('?as=other').layout).toBeUndefined();
  expect(readFilters('').layout).toBeUndefined();
});

test('the address comes before what the device chose last, and nothing kept means a list', () => {
  expect(layoutShown('list', 'cards')).toBe('list');
  expect(layoutShown(undefined, 'cards')).toBe('cards');
  expect(layoutShown(undefined, null)).toBe('list');
  expect(layoutShown(undefined, 'something else')).toBe('list');
});

test('as cards, another search starts at the first card, and a list keeps what is open', () => {
  const cards = { view: 'recipes', layout: 'cards', open: 'x' } as const;
  expect(startAgain(cards, { text: 'leeks' })).toEqual({ open: undefined });
  expect(startAgain(cards, { view: 'dishes' })).toEqual({ open: undefined });
  expect(startAgain(cards, { open: 'y' })).toEqual({});
  expect(startAgain(cards, { layout: 'list' })).toEqual({});
  expect(startAgain({ ...cards, layout: 'list' }, { text: 'leeks' })).toEqual({});
});

test('a time of year or another view is one of the rarer choices, and a type of meal is not', () => {
  expect(isRarerChosen({ view: 'recipes', typeOfMeal: 'Lunch', text: 'x' })).toBe(false);
  expect(isRarerChosen({ view: 'recipes', timeOfYear: 'Winter' })).toBe(true);
  expect(isRarerChosen({ view: 'parts' })).toBe(true);
  expect(isRarerChosen(readFilters('?allergens=gluten-free'))).toBe(true);
});
