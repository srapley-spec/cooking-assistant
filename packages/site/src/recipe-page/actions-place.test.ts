import { expect, test } from 'vitest';
import { placeData, recipeAt, type NamedRecipe } from './actions-place.ts';

/** What the built page holds is all the script has, so it has to come back as it went in. */
function there(recipe: NamedRecipe): NamedRecipe {
  const dataset = Object.fromEntries(
    Object.entries(placeData(recipe)).map(([name, value]) => [
      name.slice('data-'.length).replaceAll(/-(\w)/g, (_, letter: string) => letter.toUpperCase()),
      value,
    ]),
  );
  return recipeAt({ dataset } as unknown as HTMLElement);
}

test('the page keeps a recipe’s type of meal and colour for the script, for the tab and the tile', () => {
  const filed = { tone: 2, meal: 'Lunch', found: null };
  const soup = { id: 'soup', name: 'Soup', madeUp: false, ...filed };
  expect(placeData(soup)).toMatchObject({ 'data-tone': '2', 'data-meal': 'Lunch' });
  expect(there(soup)).toEqual(soup);
});

test('a recipe filed under nothing has neither on the page, and comes back with neither', () => {
  const none = { tone: null, meal: null, found: null };
  const toast = { id: 'toast', name: 'Toast', madeUp: true, ...none };
  expect(placeData(toast)).not.toHaveProperty('data-meal');
  expect(there(toast)).toEqual(toast);
});

test('the page keeps the picture found for a recipe, and who took it', () => {
  const found: NamedRecipe['found'] = {
    ...{ url: '/pictures/pie-1.jpg', small: '/pictures/pie-small-1.jpg', title: 'Pie & "peas"' },
    ...{
      author: 'A. Photographer',
      licence: 'Public domain' as const,
      source: 'https://pictures.example',
    },
  };
  const pie = { id: 'pie', name: 'Pie', madeUp: false, tone: null, meal: null, found };
  expect(there(pie)).toEqual(pie);
});
