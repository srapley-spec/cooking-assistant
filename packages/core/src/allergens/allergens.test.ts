import { expect, test } from 'vitest';
import type { Household, Plan, Recipe } from '../types.ts';
import { browse } from '../library/browse.ts';
import { brokenNeeds, isNeedKnown } from '../people/needs.ts';
import {
  allergenFor,
  allergenInDish,
  allergenInRecipe,
  ALLERGENS,
  otherDiets,
  withoutUntrueClaims,
} from './allergens.ts';
import { withoutChecks } from './checks.ts';
import { CLAIMED, FREE, gluten, made } from './invented.ts';
import { forReadingOut } from './read-out.ts';

const statusOf = (items: string[], over?: Partial<Recipe>) =>
  allergenInRecipe(made(items, over), gluten).status;

test('every allergen says what it is called, what has it and where that is from', () => {
  expect(new Set(ALLERGENS.map(({ id }) => id)).size).toBe(ALLERGENS.length);
  for (const { name, free, contains, sources } of ALLERGENS) {
    expect(free).toBe(`${name}-free`);
    expect(contains).toContain(name);
    expect(sources.length).toBeGreaterThan(0);
  }
});

test('nothing is free of it until a person says so, even with nothing suspicious in it', () => {
  expect(statusOf(['leeks'])).toBe('unchecked');
  expect(statusOf(['leeks'], { contains: [] })).toBe('unchecked');
  expect(statusOf(['leeks'], { contains: ['milk'], diet: ['vegan'] })).toBe('unchecked');
  expect(statusOf(['leeks'], FREE)).toBe('free');
});

test('a claim copied from a web page with a longer dash still counts', () => {
  for (const dash of ['\u2011', '\u2013']) {
    expect(statusOf([`gluten${dash}free flour`])).toBe('unchecked');
  }
});

test('a claim that came with the recipe is told apart from a check', () => {
  for (const diet of [['gluten-free'], ['vegan', 'Gluten free']]) {
    expect(allergenInRecipe(made(['leeks'], { diet }), gluten)).toEqual({
      ...{ status: 'unchecked', foods: [], isClaimed: true },
    });
  }
  const both = made(['leeks'], { ...CLAIMED, ...FREE });
  expect(allergenInRecipe(both, gluten)).toMatchObject({ status: 'free', isClaimed: false });
});

test.each([
  ...['plain flour', 'self-raising flour', 'pearl barley', 'rye bread', 'breadcrumbs', 'beer'],
  ...['couscous', 'shortbread', 'puff pastry', 'trifle sponges', 'dried spaghetti', 'spelt'],
  ...['malted milk', 'flour or gluten-free flour', 'gluten-free flour, breadcrumbs'],
  ...['gluten-free stock and flour', 'bread, not gluten-free', 'cornflour and plain flour'],
  ...['wheat flour', 'flour (or gluten-free flour)', 'bagels', 'sourdough', 'croissant', 'roux'],
  ...['Yorkshire puddings', 'hot cross buns', 'béchamel', 'udon noodles', 'apple crumble'],
  ...['gluten-free flour plus 2 tbsp wheat flour', 'gluten-free sausages wrapped in puff pastry'],
  ...[
    'gluten-free flour wheat flour',
    'gluten-free pasta. Spaghetti',
    'gluten-free flour: wheat flour',
    'gluten-free oats rolled in wheat germ',
    'gluten-free baking powder in plain flour',
  ],
  ...['loaves', 'steak pies', 'pale ale', 'bulghur', 'wheatberries', 'Christmas pudding'],
  ...['cookies', 'floured fish', 'cooking apples and flour', 'crispbreads', 'cheesecake'],
  ...['battered cod', 'breaded chicken', 'doughnuts', 'filo pastries', 'floury potatoes in flour'],
  ...['wheat flour in gluten-free sauce', 'plain flour instead of gluten-free flour'],
  ...['non-gluten-free flour', 'non gluten free flour', 'flour that isn’t gluten-free'],
  ...["flour that isn't gluten-free", 'never gluten-free flour', 'not certified gluten-free flour'],
  ...['wheat flour dusted gluten-free crackers', 'flour (non-gluten-free)'],
])('"%s" has gluten, whatever the recipe says it suits', (item) => {
  expect(statusOf([item])).toBe('contains');
  expect(statusOf([item], FREE)).toBe('contains');
});

test.each([
  ...['cornflour', 'corn flour', 'gram flour', 'buckwheat', 'buckwheat flour', 'ginger beer'],
  ...['gluten-free flour', 'gluten free plain flour', 'flour (gluten-free)', 'flour, gluten-free'],
  ...['curry powder', 'kale', 'gluten-free breadcrumbs', 'crumbled feta', 'gluten-free soy sauce'],
  ...['ginger ale', 'cottage pie', 'piece of ginger', 'kale'],
  ...['cooking apples', 'floury potatoes', 'goat’s cheese', 'glutinous rice', 'honeybuns'],
  ...['chicken browned in a saucepan', 'breadfruit', 'flourless paste', 'a wrapped cheese'],
  ...['gluten-free white bread flour', 'flour labelled gluten-free', 'gluten-free sausages'],
  ...['gluten-free pasta and gluten-free breadcrumbs', 'gluten-free dried penne'],
])('"%s" gives no reason to think it has gluten', (item) => {
  expect(allergenInRecipe(made([item]), gluten)).toEqual({
    status: 'unchecked',
    foods: [],
    isClaimed: false,
  });
  expect(statusOf([item], FREE)).toBe('free');
});

test.each([
  ...['porridge oats', 'oat flour', 'soy sauce', 'vegetable stock cube', 'sausages'],
  ...['malt vinegar', 'baking powder', 'gravy granules', 'packet stuffing', 'soba', 'wraps'],
  ...['gluten-free leeks in soy sauce', 'cooking chocolate', 'chocolate chips', 'cheeseburgers'],
])('the packet of "%s" has to be read, and a person can then say it is free', (item) => {
  expect(allergenInRecipe(made([item]), gluten)).toEqual({
    status: 'unchecked',
    foods: [item],
    isClaimed: false,
  });
  expect(statusOf([item], FREE)).toBe('free');
});

test('what a recipe says it contains counts, and so does a note on an ingredient', () => {
  expect(statusOf(['leeks'], { contains: ['wheat'], ...FREE })).toBe('contains');
  const noted = (note: string) =>
    statusOf([], { ingredients: [{ id: 'one', item: 'flour', note }], ...FREE });
  expect(noted('gluten-free')).toBe('free');
  expect(noted('or gluten-free flour')).toBe('contains');
  const thickened = { ingredients: [{ id: 'one', item: 'butter', note: 'rubbed with flour' }] };
  expect(allergenInRecipe(made([], thickened), gluten)).toEqual({
    status: 'contains',
    foods: ['butter (rubbed with flour)'],
    isClaimed: false,
  });
});

test('a dish is only as free as every part of it, however deep', () => {
  const dish = (inner: Recipe) => {
    const middle = made([], { id: 'middle', parts: [{ recipe: 'inner' }] });
    const outer = made(['leeks'], { id: 'outer', parts: [{ recipe: 'middle' }], ...FREE });
    return allergenInDish(outer, { middle, inner }, gluten);
  };
  const inner = (items: string[], over = {}) =>
    made(items, { id: 'inner', name: 'Inner', ...over });
  expect(dish(inner(['butter'], FREE)).status).toBe('free');
  expect(dish(inner(['stock']))).toEqual({
    ...{ status: 'unchecked', foods: ['stock'], isClaimed: false, parts: ['Inner'] },
  });
  expect(dish(inner(['flour'], FREE))).toMatchObject({ status: 'contains', foods: ['flour'] });
});

test('a dish with a part that is missing is never called free', () => {
  const dish = made([], { parts: [{ recipe: 'missing' }], ...FREE });
  expect(allergenInDish(dish, {}, gluten).status).toBe('unchecked');
});

test('a need is about an allergen whichever way it was entered', () => {
  for (const term of ['gluten', 'Gluten-free', 'gluten free', 'cereals containing gluten']) {
    expect(allergenFor(term)?.id).toBe('gluten');
  }
  expect(allergenFor('nuts')).toBeUndefined();
  expect(allergenFor('wheat')).toBeUndefined();
});

test('a need for it is met only by a recipe a person has checked', () => {
  const kinds = (recipe: Recipe, need: object, adaptations: Plan['adaptations'] = []) => {
    const needs = [{ id: 'need', who: 'robin', label: 'Need', ...need }];
    const people = [{ id: 'robin', name: 'Robin' }];
    const household = { v: 1, people, groups: [], needs, preferences: [] } as unknown as Household;
    const plan = { courses: [{ id: 'one', dishes: ['invented'] }], adaptations } as unknown as Plan;
    expect(isNeedKnown(needs[0] as never, {})).toBe(true);
    return brokenNeeds({ plan, recipes: { invented: recipe }, household }).map(({ kind }) => kind);
  };
  for (const need of [{ avoid: ['gluten'] }, { diet: ['gluten-free'] }]) {
    expect(kinds(made(['leeks'], { contains: [] }), need)).toEqual(['not-recorded']);
    expect(kinds(made(['leeks'], { contains: ['milk'], diet: ['vegan'] }), need)).toEqual([
      'not-recorded',
    ]);
    expect(kinds(made(['leeks'], CLAIMED), need)).toEqual(['not-recorded']);
    expect(kinds(made(['flour'], FREE), need)).toEqual(['contains']);
    expect(kinds(made(['leeks'], FREE), need)).toEqual([]);
    const stock = { id: 'stock', item: 'stock cube' };
    const added = { recipe: 'invented', path: 'ingredients/stock', value: stock, reason: '' };
    expect(kinds(made(['leeks'], FREE), need, [added])).toEqual(['not-recorded']);
  }
});

test('a claim is not shown among the diets, and is left out of no other list', () => {
  expect(otherDiets(made([], { diet: ['vegan', 'Gluten free'] }))).toEqual(['vegan']);
  expect(otherDiets(made([]))).toEqual([]);
  expect(withoutChecks(made([], FREE))).toEqual(made([]));
});

test('read out, a recipe says what is known and not what it claims', () => {
  const inner = made(['flour'], { id: 'inner', name: 'Inner' });
  const diet = ['vegan', 'gluten-free'];
  const outer = made(['leeks'], { id: 'outer', parts: [{ recipe: 'inner' }], diet, ...FREE });
  const read = forReadingOut(outer, { inner, outer });
  expect(read).not.toHaveProperty('checkedFree');
  expect(read).toMatchObject({
    diet: ['vegan'],
    allergens: [{ id: 'gluten', status: 'contains', foods: ['flour'] }],
  });
  expect(forReadingOut(made(['leeks']), {})).not.toHaveProperty('diet');
});

test('recipes can be found by whether somebody has checked them', () => {
  const of = (id: string, items: string[], over = {}) => made(items, { id, name: id, ...over });
  const all = [of('checked', ['leeks'], FREE), of('floury', ['flour'], FREE), of('unsaid', ['x'])];
  const menu = { v: 1, id: 'menu', name: 'Menu', courses: [] as unknown[] };
  menu.courses = [{ id: 'one', name: 'One', dishes: ['checked', 'floury'] }];
  const library = {
    recipes: Object.fromEntries(all.map((one) => [one.id, one])),
    menus: { menu: menu as never },
  };
  const found = (status: 'free' | 'unchecked') =>
    browse(library, { allergen: { id: 'gluten', status } });
  const ids = (list: Recipe[]) => list.map(({ id }) => id);
  expect(ids(found('free').recipes)).toEqual(['checked']);
  expect(ids(found('unchecked').recipes)).toEqual(['unsaid']);
  expect(found('free').menus).toMatchObject([{ isMatch: false, courses: [{}] }]);
  expect(found('free').menus.flatMap(({ courses }) => ids(courses[0]?.dishes ?? []))).toEqual([
    'checked',
  ]);
  expect(browse(library, { allergen: { id: 'unknown', status: 'free' } }).recipes).toEqual([]);
});

test('a claim goes once the recipe has what it says it is free of, and nothing else does', () => {
  const bread = made(['plain flour'], { diet: ['vegan', 'Gluten free'] });
  expect(withoutUntrueClaims(bread, {}).diet).toEqual(['vegan']);
  expect(withoutUntrueClaims(made(['plain flour'], CLAIMED), {})).not.toHaveProperty('diet');
  const rice = made(['rice'], CLAIMED);
  expect(withoutUntrueClaims(rice, {})).toBe(rice);
  const sauce = made(['plain flour'], { id: 'sauce' });
  const dish = made(['rice'], { ...CLAIMED, parts: [{ recipe: 'sauce' }] });
  expect(withoutUntrueClaims(dish, { sauce })).not.toHaveProperty('diet');
});
