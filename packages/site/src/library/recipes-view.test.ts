import { expect, test } from 'vitest';
import { categories, menu, recipes } from '../../../../tests/fixtures/index.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import type { Filters } from './filters.ts';
import { toRecipesView } from './recipes-view.ts';

const another = { ...menu, id: 'another', name: 'Another menu' };
const catalogue: Catalogue = {
  v: 1,
  recipes,
  menus: { [menu.id]: menu, [another.id]: another },
  cooks: [],
  categories,
};
const anyOpen = (over: Partial<Filters>) =>
  toRecipesView(
    catalogue,
    { view: 'menus', ...over },
    { openRecipe: undefined, folds: {}, fold: () => undefined },
  ).menus.map(({ courses }) => courses.some(({ open }) => open));

test('a made-up recipe nobody has cooked says so in the list, before anything else', () => {
  const { 'example-soup': soup } = recipes;
  if (!soup) throw new Error('the example has a soup');
  const { rows } = toRecipesView(
    { ...catalogue, recipes: { ...recipes, [soup.id]: { ...soup, untested: true } } },
    { view: 'dishes' },
    { openRecipe: undefined, folds: {}, fold: () => undefined },
  );
  const marked = rows.rows.filter(({ detail }) => detail?.startsWith('Not cooked yet'));
  expect(marked.map(({ title }) => title)).toEqual([soup.name]);
});

test('with several menus courses start folded, and a search opens what it found', () => {
  expect(anyOpen({})).toEqual([false, false]);
  expect(anyOpen({ text: 'leeks' })).toEqual([true, true]);
});
