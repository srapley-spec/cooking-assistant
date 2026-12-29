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
