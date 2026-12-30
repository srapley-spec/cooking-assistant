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
  const { cookedCounts, lists, chosen } = toRecipesView(
    unknown,
    { view: 'recipes', cooked: false },
    { openRecipe: undefined, folds: {}, fold: () => undefined },
  );
  expect(cookedCounts).toBeNull();
  const rows = lists.flatMap((list) => list.rows);
  expect(rows).toHaveLength(all);
  expect(rows.filter(({ cooked }) => cooked !== undefined)).toEqual([]);
  // Nor is a filter named that is not in use.
  expect(chosen).toEqual([]);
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

const cardsOf = (filters: Omit<Filters, 'layout'>) => {
  const { cards } = viewOf({ ...filters, layout: 'cards' });
  if (!cards) throw new Error('No cards');
  return cards;
};

test('as cards, the list is the same recipes in the same order, and no rows', () => {
  const rows = listed({})[ALL_RECIPES];
  const asCards = viewOf({ view: 'recipes', layout: 'cards' });
  expect(asCards.cards?.slides.map(({ name }) => name)).toEqual(rows);
  expect(asCards.lists.flatMap((list) => list.rows)).toEqual([]);
  expect(asCards.isEmpty).toBe(false);
  expect(viewOf({ view: 'recipes' }).cards).toBeNull();
  expect(viewOf({ view: 'recipes', layout: 'list' }).cards).toBeNull();
});

test('a dish on two menus is one card, and the menus are not drawn round the cards', () => {
  const byMenu = viewOf({ view: 'menus', layout: 'cards' });
  const ids = byMenu.cards?.slides.map(({ id }) => id) ?? [];
  expect(ids).toEqual([...new Set(ids)]);
  expect(ids).toEqual(expect.arrayContaining(menu.courses.flatMap(({ dishes }) => dishes)));
  expect(byMenu.menus).toEqual([]);
});

test('the card looked at is the one the address names, or the first', () => {
  const { slides } = cardsOf({ view: 'recipes' });
  const third = slides[2]?.id;
  expect(cardsOf({ view: 'recipes' }).current).toBe(0);
  expect(cardsOf({ view: 'recipes', open: third }).current).toBe(2);
  expect(cardsOf({ view: 'recipes', open: 'not-a-recipe' }).current).toBe(0);
});

test('only the card looked at and the ones beside it are worked out in full', () => {
  const full = (open?: string) =>
    cardsOf({ view: 'recipes', open }).slides.map(({ recipe }) => recipe !== null);
  const { slides } = cardsOf({ view: 'recipes' });
  expect(full()).toEqual(slides.map((_, at) => at <= 1));
  expect(full(slides[3]?.id)).toEqual(slides.map((_, at) => at >= 2 && at <= 4));
  expect(cardsOf({ view: 'recipes' }).slides[0]?.recipe?.name).toBe(slides[0]?.name);
});

test('a search with no recipes has no cards and says nothing matches', () => {
  const found = viewOf({ view: 'recipes', layout: 'cards', text: 'nothing like it' });
  expect(found.cards?.slides).toEqual([]);
  expect(found.isEmpty).toBe(true);
});

test('a recipe with no page yet has the screen to itself from a list, and is one of the cards', () => {
  const [unbuilt = ''] = Object.keys(recipes);
  const viewWith = (layout: Filters['layout']) =>
    toRecipesView(
      { ...catalogue, unbuilt: [unbuilt] },
      { view: 'recipes', layout, open: unbuilt },
      { openRecipe: undefined, folds: {}, fold: () => undefined },
    );
  expect(viewWith('list').alone).toBe(true);
  const asCards = viewWith('cards');
  expect(asCards.alone).toBe(false);
  expect(asCards.cards?.slides[asCards.cards.current]?.id).toBe(unbuilt);
});

test('a card filed out of what is shown stays where it was, and is gone once somebody moves on', () => {
  const lunch = { view: 'recipes', layout: 'cards', text: 'invented for tests' } as const;
  const before = cardsOf(lunch).slides.map(({ id }) => id);
  const [first = '', held = ''] = before;
  const refiled: Catalogue = {
    ...catalogue,
    recipes: { ...recipes, [held]: { ...recipes[held], source: { title: 'Elsewhere' } } as never },
  };
  const after = (open: string, cardsBefore?: string[]) =>
    toRecipesView(
      refiled,
      { ...lunch, open },
      {
        openRecipe: undefined,
        folds: {},
        fold: () => undefined,
        ...(cardsBefore && { cardsBefore }),
      },
    ).cards;
  expect(before.length).toBeGreaterThan(1);
  expect(after(held, before)?.slides.map(({ id }) => id)).toEqual(before);
  expect(after(held, before)?.current).toBe(1);
  expect(after(first, before)?.slides.map(({ id }) => id)).toEqual(
    before.filter((id) => id !== held),
  );
  expect(after(held)?.current).toBe(0);
});

test('the only card, filed out of what is shown, is still there and not nothing', () => {
  const only: Catalogue = { ...catalogue, recipes: {}, menus: {} };
  const soup = recipes['example-soup'];
  if (!soup) throw new Error('No soup');
  const found = toRecipesView(
    { ...only, recipes: { [soup.id]: { ...soup, typeOfMeal: ['Dinner'] } } },
    { view: 'recipes', layout: 'cards', typeOfMeal: 'Lunch', open: soup.id },
    { openRecipe: undefined, folds: {}, fold: () => undefined, cardsBefore: [soup.id] },
  );
  expect(found.cards?.slides.map(({ id }) => id)).toEqual([soup.id]);
  expect(found.isEmpty).toBe(false);
});

test('by menu, the dishes on the menus count for what a row that says nothing means', () => {
  const onMenus = new Set(menu.courses.flatMap(({ dishes }) => dishes));
  const only = Object.fromEntries(Object.entries(recipes).filter(([id]) => onMenus.has(id)));
  const { lists, unsaid } = toRecipesView(
    { ...catalogue, recipes: only },
    { view: 'menus' },
    { openRecipe: undefined, folds: {}, fold: () => undefined },
  );
  expect(lists.flatMap(({ rows }) => rows)).toEqual([]);
  expect(unsaid).toMatch(/gluten, nobody has checked/);
});

test('a filed recipe has its type of meal for the tab on its row, and the line beside it leaves it out', () => {
  const filed: Catalogue = {
    ...catalogue,
    categories: { ...categories, typeOfMeal: ['Supper', 'Tea'] },
    recipes: {
      ...recipes,
      [soup.id]: { ...soup, typeOfMeal: ['Tea', 'Supper'], timeOfYear: [] },
      [roast.id]: { ...roast, typeOfMeal: [] },
    },
  };
  const rows = toRecipesView(
    filed,
    { view: 'recipes' },
    { openRecipe: undefined, folds: {}, fold: () => undefined },
  ).lists.flatMap((list) => list.rows);
  const row = (name: string) => rows.find(({ title }) => title === name);
  expect(row(soup.name)?.look).toMatchObject({ tone: 2, meal: 'Tea' });
  expect(row(soup.name)?.detail).toMatch(/^Supper(?! · Tea|, Tea)/);
  expect(row(roast.name)?.look).toMatchObject({ tone: null, meal: null });
});

test('what a recipe contains is kept apart from its other details, so that it is never cut short', () => {
  const rows = viewOf({ view: 'recipes' }).lists.flatMap((list) => list.rows);
  const withGluten = rows.filter(({ allergens }) => allergens?.includes('Contains gluten'));
  expect(withGluten.length).toBeGreaterThan(0);
  expect(rows.every(({ detail }) => !detail?.includes('Contains'))).toBe(true);
});
