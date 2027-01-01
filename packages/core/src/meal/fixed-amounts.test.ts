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
  ['Grease a 20cm tray-bake tin.', true],
  ['Put the joint in the roasting tin.', false],
  ['Open the tin of tomatoes.', false],
])('"%s" means the amounts are fixed: %s', (text, whole) => {
  expect(hasFixedAmounts(recipe('r', [timer('one', 5, { text })]))).toBe(whole);
  expect(hasFixedAmounts(recipe('r', [timer('one', 5, { detail: [text] })]))).toBe(whole);
});

const butter = (quantity: number) => [{ id: 'butter', item: 'butter', quantity, unit: 'g' }];

test('the icing of a whole cake is made for the whole cake, in the plan and in the shop', () => {
  const iced = cake({ parts: [{ recipe: 'icing' }] });
  const icing = recipe('icing', [timer('beat', 5)], { serves: 5, ingredients: butter(100) });
  const all = { cake: iced, icing };
  const needed = planIngredients(forTwo(iced), all);
  expect(needed.ok && needed.ingredients.map(({ quantity }) => quantity)).toEqual([200, 3, 300]);
  const shop = shoppingList(forTwo(iced), all);
  expect(shop.ok && shop.lines.map(({ quantity }) => quantity)).toEqual([200, 3, 300]);
});

test('a part that cannot grow is said to be short of what the cake needs', () => {
  const iced = cake({ parts: [{ recipe: 'icing' }] });
  const icing = recipe('icing', [timer('beat', 5)], {
    serves: 6,
    fixedAmounts: true,
    ingredients: butter(100),
  });
  const { notices } = served([iced], { headCount: 2 }, undefined, [icing]);
  const aboutAmounts = notices.filter(({ kind }) => kind !== 'part-not-awaited');
  expect(aboutAmounts.map(({ message }) => message)).toEqual([
    'icing makes enough for 6, and 10 are needed.',
    'cake keeps its amounts as written, for 10, and 2 are eating.',
  ]);
});

test('the filling fits the pastry when only the pastry names the tin', () => {
  const tart = recipe('tart', [timer('fill', 5)], {
    ...{ serves: 8, ingredients: butter(400), parts: [{ recipe: 'pastry' }] },
  });
  const line = [timer('line', 5, { text: 'Line a flan tin' })];
  const pastry = recipe('pastry', line, { serves: 8, ingredients: butter(200) });
  const quantitiesOf = (dish: Recipe) => {
    const result = planIngredients(forTwo(dish), { tart: dish, pastry });
    return result.ok && result.ingredients.map(({ quantity }) => quantity);
  };
  expect(quantitiesOf(tart)).toEqual([200, 400]);
  expect(quantitiesOf({ ...tart, fixedAmounts: false })).toEqual([200, 100]);
});

test('an egg is never cut, and never rounded away', () => {
  const mix = (quantity: number, more = {}) =>
    recipe('mix', [timer('fry', 5)], {
      serves: 4,
      ingredients: [{ id: 'e', item: 'eggs, beaten', quantity, ...more }],
    });
  expect(quantities(mix(0.5), 4)).toEqual([0.5]);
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
