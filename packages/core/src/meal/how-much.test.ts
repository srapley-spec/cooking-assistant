import { expect, test } from 'vitest';
import { recipe, served, timer } from '../../../../tests/fixtures/invent.ts';
import { shoppingList } from '../shopping/shopping-list.ts';
import type { Plan, Recipe, RecipeMap } from '../types.ts';
import { validatePlan } from '../validate/documents.ts';
import { howMuchToAsk, keyIngredients, type HowMuch } from './how-much.ts';
import { planIngredients } from './ingredients.ts';

const loaf = (more: Partial<Recipe> = {}): Recipe =>
  recipe('loaf', [timer('bake', 60, { equipment: 'loaf-tin', uses: ['bananas', 'eggs'] })], {
    serves: 10,
    ingredients: [
      { id: 'salt', item: 'salt', amount: 'a pinch' },
      { id: 'foil', item: 'foil', quantity: 1, scales: false },
      { id: 'flour', item: 'flour', quantity: 300, unit: 'g' },
      { id: 'bananas', item: 'ripe bananas', quantity: 5 },
      { id: 'eggs', item: 'eggs', quantity: 3 },
    ],
    keyIngredient: 'bananas',
    ...more,
  });
const stew = recipe('stew', [timer('simmer', 60)], {
  serves: 4,
  ingredients: [{ id: 'beef', item: 'beef', quantity: 800, unit: 'g' }],
});

const planFor = (dishes: string[], more: Partial<Plan> = {}): Plan => ({
  ...{ v: 1, id: 'p', date: '2031-01-05', kitchen: 'home', headCount: 2 },
  courses: [{ id: 'c', name: 'C', serveAt: '2031-01-05T12:00:00+01:00', dishes }],
  ...more,
});
const bananas = (quantity: number): HowMuch => ({
  by: 'ingredient',
  ingredient: 'bananas',
  quantity,
});
const people: HowMuch = { by: 'people' };

function made(all: RecipeMap, asked: HowMuch | undefined, more: Partial<Plan> = {}) {
  const plan = planFor(['loaf'], { ...(asked && { amounts: { loaf: asked } }), ...more });
  const worked = planIngredients(plan, all);
  const shop = shoppingList(plan, all);
  if (!worked.ok || !shop.ok) throw new Error(JSON.stringify([worked, shop]));
  const amounts = worked.ingredients.flatMap(({ quantity }) => quantity ?? []);
  expect(shop.lines.flatMap(({ quantity }) => quantity ?? []).toSorted()).toEqual(
    amounts.toSorted(),
  );
  return { amounts, notices: worked.notices.map(({ message }) => message) };
}

test('what you have of the key ingredient sizes everything else, whoever is eating', () => {
  expect(made({ loaf: loaf() }, bananas(5)).amounts).toEqual([1, 300, 5, 3]);
  expect(made({ loaf: loaf() }, bananas(3)).amounts).toEqual([1, 180, 3, 2]);
  expect(made({ loaf: loaf() }, bananas(10), { headCount: 30 }).amounts).toEqual([1, 600, 10, 6]);
});

test('asked to follow the people eating, even a loaf does', () => {
  expect(made({ loaf: loaf() }, people).amounts).toEqual([1, 60, 1, 1]);
  expect(made({ loaf: loaf() }, undefined).amounts).toEqual([1, 300, 5, 3]);
});

test('the steps take the same amounts as the shopping', () => {
  const { steps } = served([loaf()], { headCount: 2, amounts: { loaf: bananas(3) } });
  expect(steps[0]?.ingredients).toMatchObject([{ quantity: 3 }, { quantity: 2 }]);
});

test('a loaf made smaller or bigger needs another tin and another time, and says so', () => {
  const { notices } = made({ loaf: loaf() }, people);
  expect(notices).toEqual([
    'loaf is smaller than usual: for about 2, not 10. Its tin or dish and its times are still the ones for 10: use a smaller one and check it early.',
  ]);
  expect(made({ loaf: loaf() }, bananas(10)).notices[0]).toMatch(/is bigger .* allow longer\.$/);
  expect(made({ loaf: loaf() }, bananas(5.2)).notices).toEqual([]);
  expect(made({ loaf: loaf() }, bananas(5)).notices).toEqual([
    'loaf keeps its amounts as written, for 10, and 2 are eating.',
  ]);
});

test('too little of it for the people eating is said in whole portions', () => {
  const { notices } = made({ loaf: loaf() }, bananas(1.7), { headCount: 6 });
  expect(notices).toContain('loaf makes enough for 3, and 6 are eating.');
});

test('a dish made in batches says how many it was written for', () => {
  const fry = timer('fry', 5, { repeat: { times: 4 }, uses: ['bananas'] });
  const { amounts, notices } = made({ loaf: loaf({ steps: [fry] }) }, people);
  expect(amounts).toEqual([1, 60, 1, 1]);
  expect(notices.join()).toContain('It still says 4 batches');
});

test('the icing follows the cake, however its own amounts are written', () => {
  const icing = recipe('icing', [timer('beat', 5)], {
    ...{ serves: 10, fixedAmounts: true },
    ingredients: [{ id: 'butter', item: 'butter', quantity: 200, unit: 'g' }],
  });
  const all = { loaf: loaf({ parts: [{ recipe: 'icing' }] }), icing };
  expect(made(all, bananas(5)).amounts[0]).toBe(200);
  expect(made(all, people).amounts[0]).toBe(40);
  expect(made({ ...all, icing: { ...icing, fixedAmounts: false } }, people).amounts[0]).toBe(40);
});

test('the key ingredient comes first, then whatever else can be measured', () => {
  expect(keyIngredients(loaf()).map(({ id }) => id)).toEqual(['bananas', 'flour', 'eggs']);
  const unnamed = loaf({ keyIngredient: 'plums' });
  expect(keyIngredients(unnamed).map(({ id }) => id)).toEqual(['flour', 'bananas', 'eggs']);
});

test('the likely answer is the amounts as written for a loaf, and the people for a stew', () => {
  const all = { loaf: loaf(), stew };
  expect(howMuchToAsk(planFor(['loaf']), all)).toMatchObject([{ likely: bananas(5) }]);
  expect(howMuchToAsk(planFor(['loaf']), all)[0]?.answer).toBeUndefined();
  expect(howMuchToAsk(planFor(['stew']), all)).toMatchObject([{ likely: people }]);
  // Each dish of a meal has its own, once, however many courses it is in.
  expect(howMuchToAsk(planFor(['loaf', 'stew', 'loaf']), all)).toMatchObject([
    { recipe: { id: 'loaf' }, likely: bananas(5) },
    { recipe: { id: 'stew' }, likely: people },
  ]);
  const plain = recipe('plain', [timer('stir', 5)]);
  expect(howMuchToAsk(planFor(['plain']), { plain })).toEqual([]);
});

test('if the ingredient has gone, it is asked again and the usual amounts are used', () => {
  const adaptations = [
    { recipe: 'loaf', path: 'ingredients/bananas', value: null, reason: 'none left' },
  ];
  const all = { loaf: loaf({ steps: [timer('bake', 60, { equipment: 'loaf-tin' })] }) };
  const plan = planFor(['loaf'], { amounts: { loaf: bananas(3) }, adaptations });
  expect(howMuchToAsk(plan, all)[0]?.answer).toBeUndefined();
  const { amounts, notices } = made(all, bananas(3), { adaptations });
  expect(amounts).toEqual([1, 300, 3]);
  expect(notices.join()).toContain('Say again how much to make');
});

test('an amount of nothing is refused', () => {
  const plan = planFor(['loaf'], { amounts: { loaf: bananas(0) } });
  expect(validatePlan(plan, { recipes: { loaf: loaf() } }).errors).not.toEqual([]);
});

test('an answer in another unit than the recipe has now is not followed, and it is asked again', () => {
  const grams = loaf({
    ingredients: [{ id: 'bananas', item: 'ripe bananas', quantity: 500, unit: 'g' }],
    steps: [timer('bake', 60, { equipment: 'loaf-tin' })],
  });
  const { amounts, notices } = made({ loaf: grams }, bananas(3));
  expect(amounts).toEqual([500]);
  expect(notices.join()).toContain('Say again how much to make');
  const plan = planFor(['loaf'], { amounts: { loaf: bananas(3) } });
  expect(howMuchToAsk(plan, { loaf: grams })).toMatchObject([
    { answer: undefined, likely: { quantity: 500, unit: 'g' } },
  ]);
});

test('with half the batches, the likely answer is what they take, and agreeing warns of nothing', () => {
  const all = { loaf: loaf({ steps: [timer('fry', 5, { repeat: { times: 4 } })] }) };
  const adaptations = [
    { recipe: 'loaf', path: 'steps/fry/repeat/times', value: 2, reason: 'Fewer.' },
  ];
  const usual = made(all, undefined, { adaptations });
  const likely = howMuchToAsk(planFor(['loaf'], { adaptations }), all)[0]?.likely;
  expect(likely).toEqual(bananas(2.5));
  const agreed = made(all, likely, { adaptations });
  expect(agreed.amounts).toEqual(usual.amounts);
  expect(agreed.notices.join()).not.toContain('than usual');
  expect(made(all, bananas(5), { adaptations }).notices.join()).toContain('bigger');
});

test('two of three batches offer an amount that can be weighed, and agreeing is no change', () => {
  const butter = { id: 'butter', item: 'butter', quantity: 200, unit: 'g' };
  const fry = timer('fry', 5, { repeat: { times: 3 } });
  const all = { loaf: loaf({ ingredients: [butter], steps: [fry] }) };
  const adaptations = [
    { recipe: 'loaf', path: 'steps/fry/repeat/times', value: 2, reason: 'Fewer.' },
  ];
  const likely = howMuchToAsk(planFor(['loaf'], { adaptations }), all)[0]?.likely;
  expect(likely).toMatchObject({ quantity: 133.3, unit: 'g' });
  expect(made(all, likely, { adaptations }).notices.join()).not.toContain('than usual');
});

test('a small change to a dish for 2 does not say it is for 2 and not 2', () => {
  const text = made({ loaf: loaf({ serves: 2 }) }, bananas(4)).notices.join();
  expect(text).toContain('loaf is smaller than usual. Its tin');
});
