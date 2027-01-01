import { expect, test } from 'vitest';
import { recipe, served, timer } from '../../../../tests/fixtures/invent.ts';
import { shoppingList } from '../shopping/shopping-list.ts';
import type { Recipe } from '../types.ts';
import { planIngredients } from './ingredients.ts';
import { hasFixedAmounts } from './fixed-amounts.ts';

const cake = (more: Partial<Recipe> = {}): Recipe =>
  recipe('cake', [timer('bake', 50, { equipment: 'cake-tin', uses: ['eggs', 'flour'] })], {
    serves: 10,
    ingredients: [
      { id: 'eggs', item: 'Large eggs', quantity: 3 },
      { id: 'flour', item: 'flour', quantity: 300, unit: 'g' },
    ],
    ...more,
  });

const forTwo = (dish: Recipe, headCount = 2) => ({
  ...{ v: 1 as const, id: 'p', date: '2031-01-05', kitchen: 'home' as const, headCount },
  courses: [{ id: 'c', name: 'C', serveAt: '2031-01-05T12:00:00+01:00', dishes: [dish.id] }],
});

function quantities(dish: Recipe, headCount?: number) {
  const result = planIngredients(forTwo(dish, headCount), { [dish.id]: dish });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.ingredients.map(({ quantity }) => quantity);
}

test('a cake for ten is still a whole cake when two are eating, in the plan, the steps and the shop', () => {
  expect(quantities(cake())).toEqual([3, 300]);
  const { steps, notices } = served([cake()], { headCount: 2 });
  expect(steps[0]?.ingredients).toMatchObject([{ quantity: 3 }, { quantity: 300 }]);
  expect(notices).toMatchObject([
    {
      kind: 'fixed-amounts',
      message: 'cake keeps its amounts as written, for 10, and 2 are eating.',
    },
  ]);
  const shop = shoppingList(forTwo(cake()), { cake: cake() });
  expect(shop.ok && shop.lines.map(({ quantity }) => quantity)).toEqual([3, 300]);
});

test('a whole cake does not grow either: the plan says that it is short', () => {
  expect(quantities(cake(), 12)).toEqual([3, 300]);
  const { notices } = served([cake()], { headCount: 12 });
  expect(notices.map(({ kind }) => kind)).toEqual(['too-few-portions']);
  expect(served([cake()], { headCount: 10 }).notices).toEqual([]);
});

test('what the recipe says about its amounts wins over the tin it names', () => {
  expect(quantities(cake({ fixedAmounts: false }))).toEqual([1, 60]);
  const trifle = recipe('trifle', [timer('chill', 60)], { fixedAmounts: true });
  expect(hasFixedAmounts(trifle)).toBe(true);
});

test.each([
  ['Line a 2lb loaf tin with paper.', true],
  ['Press the crumbs into a Springform tin.', true],
  ['Put the joint in the roasting tin.', false],
  ['Open the tin of tomatoes.', false],
])('"%s" means the amounts are fixed: %s', (text, whole) => {
  expect(hasFixedAmounts(recipe('r', [timer('one', 5, { text })]))).toBe(whole);
  expect(hasFixedAmounts(recipe('r', [timer('one', 5, { detail: [text] })]))).toBe(whole);
});

test('an egg is never cut, and never rounded away', () => {
  const mix = (quantity: number, more = {}) =>
    recipe('mix', [timer('fry', 5)], {
      serves: 4,
      ingredients: [{ id: 'e', item: 'eggs, beaten', quantity, ...more }],
    });
  expect(quantities(mix(1), 1)).toEqual([1]);
  expect(quantities(mix(1), 5)).toEqual([1]);
  expect(quantities(mix(2), 3)).toEqual([2]);
  expect(quantities(mix(100, { unit: 'g' }), 1)).toEqual([25]);
  expect(quantities(mix(1, { item: 'eggplant' }), 2)).toEqual([0.5]);
});

test('eggs split between two ways of cooking are whole in each, and there are enough for both', () => {
  const options = ['soft', 'hard'].map((id) => ({ id, label: id }));
  const boiled = recipe('boiled', [timer('boil', 5)], {
    serves: 2,
    choices: [{ id: 'how', label: 'How', split: true, options }],
    ingredients: [{ id: 'eggs', item: 'eggs', quantity: 3 }],
  });
  const plan = { ...forTwo(boiled), choices: { boiled: { how: { soft: 1, hard: 1 } } } };
  const result = planIngredients(plan, { boiled });
  expect(result.ok && result.ingredients).toMatchObject([
    { quantity: 4, shares: [{ quantity: 2 }, { quantity: 2 }] },
  ]);
});
