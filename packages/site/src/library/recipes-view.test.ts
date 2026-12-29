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
const viewOf = (filters: Filters) =>
  toRecipesView(catalogue, filters, { openRecipe: undefined, folds: {}, fold: () => undefined });
const anyOpen = (over: Partial<Filters>) =>
  viewOf({ view: 'menus', ...over }).menus.map(({ courses }) => courses.some(({ open }) => open));

test('a made-up recipe nobody has cooked says so in the list, before anything else', () => {
  const { 'example-soup': soup } = recipes;
  if (!soup) throw new Error('the example has a soup');
  const { lists } = toRecipesView(
    { ...catalogue, recipes: { ...recipes, [soup.id]: { ...soup, untested: true } } },
    { view: 'dishes' },
    { openRecipe: undefined, folds: {}, fold: () => undefined },
  );
  const marked = lists
    .flatMap(({ rows }) => rows)
    .filter(({ detail }) => detail?.startsWith('Not cooked yet'));
  expect(marked.map(({ title }) => title)).toEqual([soup.name]);
});

test('with several menus courses start folded, and a search opens what it found', () => {
  expect(anyOpen({})).toEqual([false, false]);
  expect(anyOpen({ text: 'leeks' })).toEqual([true, true]);
});

const listed = (filters: Omit<Filters, 'view'>) =>
  Object.fromEntries(
    viewOf({ view: 'recipes', ...filters }).lists.map(({ title, rows }) => [
      title,
      rows.map((row) => row.title),
    ]),
  );
const ALL_RECIPES = 'All recipes, newest first';

test('all recipes are every dish and part, with menus only when one is looked for', () => {
  const everything = listed({});
  expect(everything[ALL_RECIPES]).toHaveLength(Object.keys(recipes).length);
  expect(everything['Menus']).toEqual([]);
  expect(listed({ text: menu.name })['Menus']).toEqual([menu.name]);
  expect(listed({ text: 'leeks' })['Menus']).toEqual([]);
});

test('finding only a menu is not finding nothing', () => {
  const found = viewOf({ view: 'recipes', text: 'another menu' });
  expect(found.lists.map(({ rows }) => rows.length)).toEqual([1, 0]);
  expect(found.isEmpty).toBe(false);
  expect(viewOf({ view: 'recipes', text: 'nothing like it' }).isEmpty).toBe(true);
});

test('among all recipes, a part says which dish it belongs to', () => {
  const rows = viewOf({ view: 'recipes' }).lists.flatMap((list) => list.rows);
  const butter = rows.find(({ title }) => title === recipes['example-butter']?.name);
  expect(butter?.detail).toContain(`Part of ${recipes['example-roast']?.name ?? '?'}`);
});
