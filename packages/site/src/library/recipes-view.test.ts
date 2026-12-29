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
  knowsCooked: true,
};
const viewOf = (filters: Filters) =>
  toRecipesView(catalogue, filters, { openRecipe: undefined, folds: {}, fold: () => undefined });
const anyOpen = (over: Partial<Filters>) =>
  viewOf({ view: 'menus', ...over }).menus.map(({ courses }) => courses.some(({ open }) => open));

const { 'example-soup': soup, 'example-roast': roast } = recipes;
if (!soup || !roast) throw new Error('the examples have a soup and a roast');
const soupToCook: Catalogue = {
  ...catalogue,
  recipes: { ...recipes, [soup.id]: { ...soup, untested: true } },
};
const withSoupToCook = (filters: Partial<Filters>) =>
  toRecipesView(
    soupToCook,
    { view: 'recipes', ...filters },
    { openRecipe: undefined, folds: {}, fold: () => undefined },
  );
const all = Object.keys(recipes).length;

test('every recipe in a list says whether anybody has cooked it', () => {
  const rows = withSoupToCook({}).lists.flatMap((list) => list.rows);
  expect(rows.filter(({ cooked }) => cooked === false).map(({ title }) => title)).toEqual([
    soup.name,
  ]);
  expect(rows.filter(({ cooked }) => cooked)).toHaveLength(all - 1);
});

test('each part of the switch says how many it would show, with the other choices as they are', () => {
  expect(withSoupToCook({}).cookedCounts).toEqual({ all, cooked: all - 1, notYet: 1 });
  const found = { all: 1, cooked: 0, notYet: 1 };
  expect(withSoupToCook({ text: 'leeks', cooked: true }).cookedCounts).toEqual(found);
  // The soup is on two menus, and is still one recipe.
  expect(withSoupToCook({ text: 'leeks', view: 'menus' }).cookedCounts).toEqual(found);
});

test('where it is not known which are cooked nothing says so, and nothing is left out for it', () => {
  const unknown = { ...soupToCook, knowsCooked: false };
  const { cookedCounts, lists } = toRecipesView(
    unknown,
    { view: 'recipes', cooked: false },
    { openRecipe: undefined, folds: {}, fold: () => undefined },
  );
  expect(cookedCounts).toBeNull();
  const rows = lists.flatMap((list) => list.rows);
  expect(rows).toHaveLength(all);
  expect(rows.filter(({ cooked }) => cooked !== undefined)).toEqual([]);
});

test('one kind is listed under its own name, and an empty one says why', () => {
  const { lists } = withSoupToCook({ cooked: false });
  expect(lists.map(({ title, rows }) => [title, rows.length])).toEqual([
    ['Menus', 0],
    ['Not cooked yet, newest first', 1],
  ]);
  const { isEmpty, empty } = viewOf({ view: 'recipes', cooked: false });
  expect([isEmpty, empty]).toEqual([true, expect.stringContaining('waiting to be cooked')]);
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
