import { expect, test } from 'vitest';
import { kitchen, plan, recipes } from '../../../../tests/fixtures/index.ts';
import { recipe, served, timer } from '../../../../tests/fixtures/invent.ts';
import { buildTimeline } from '../timeline/build.ts';
import type { Plan } from '../types.ts';
import { planIngredients } from './ingredients.ts';

const need = (change: Partial<Plan>) => {
  const result = planIngredients({ ...plan, ...change }, recipes);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return (recipeId: string, id: string) =>
    result.ingredients.find((item) => item.recipeId === recipeId && item.id === id);
};
const CARROTS = 'example-steamed-carrots';
const PUDDINGS = 'example-batch-puddings';

test('quantities scale by the people eating, except those that do not', () => {
  const nine = need({ headCount: 9 });
  expect(nine('example-soup', 'leeks')?.quantity).toBe(6.75);
  expect(nine('example-roast', 'stock')?.quantity).toBe(750);
  expect(nine('example-roast', 'bird')?.quantity).toBe(2.5);
  expect(nine('example-roast', 'salt')).toMatchObject({ amount: 'to taste' });
  expect(nine('example-butter', 'butter')).toMatchObject({
    quantity: 150,
    dishId: 'example-roast',
  });
});

test('a split choice divides the quantity by head count', () => {
  expect(need({})(CARROTS, 'carrots')).toMatchObject({
    quantity: 600,
    shares: [
      { optionId: 'crunchy', headCount: 4, quantity: 400 },
      { optionId: 'soft', headCount: 2, quantity: 200 },
    ],
  });
});

test('an ingredient for an option appears only when it is chosen', () => {
  expect(need({})(CARROTS, 'honey')).toBeUndefined();
  const honey = { [CARROTS]: { doneness: { soft: 6 }, glaze: 'honey' } };
  expect(need({ choices: honey })(CARROTS, 'honey')?.quantity).toBe(1);
});

test('a batch recipe scales with its batches, not the people, and says when it is short', () => {
  expect(need({ headCount: 12 })(PUDDINGS, 'flour')?.quantity).toBe(400);
  const adaptations = [
    { recipe: PUDDINGS, path: 'steps/heat-tin/repeat/times', value: 2, reason: 'Invented' },
  ];
  expect(need({ adaptations })(PUDDINGS, 'flour')?.quantity).toBe(200);
  const built = buildTimeline({ ...plan, adaptations, headCount: 13 }, recipes, kitchen);
  expect(built.ok && built.timeline.notices).toMatchObject([
    {
      kind: 'too-few-portions',
      message: 'Example batch puddings makes enough for 12, and 13 are eating.',
    },
  ]);
});

test('when only some people have a dish, it is made for them', () => {
  const counted = (doneness: Record<string, number>) =>
    need({ choices: { [CARROTS]: { doneness, glaze: 'honey' } } });
  const one = counted({ crunchy: 1 });
  expect(one(CARROTS, 'carrots')).toMatchObject({
    quantity: 100,
    shares: [{ optionId: 'crunchy', headCount: 1, quantity: 100 }],
  });
  expect(one(CARROTS, 'honey')?.quantity).toBeCloseTo(1 / 6);
  expect(one('example-soup', 'leeks')?.quantity).toBe(4.5);
  expect(counted({ crunchy: 0, soft: 0 })(CARROTS, 'carrots')).toBeUndefined();
});

test('a part is made for the people having the dish it is in', () => {
  const choices = [
    {
      id: 'x',
      label: 'X',
      split: true,
      options: [
        { id: 'yes', label: 'Yes' },
        { id: 'extra', label: 'Extra' },
      ],
    },
  ];
  const some = recipe('some', [timer('cook', 5, { after: ['sauce/mix'] })], {
    parts: [{ recipe: 'sauce' }],
    choices,
  });
  const sauce = recipe('sauce', [timer('mix', 5)], {
    choices,
    ingredients: [{ id: 'milk', item: 'milk', quantity: 600, unit: 'ml' }],
  });
  const result = planIngredients(
    {
      ...plan,
      courses: plan.courses.slice(0, 1).map((course) => ({ ...course, dishes: ['some'] })),
      choices: { some: { x: { yes: 2 } }, sauce: { x: { yes: 4, extra: 2 } } },
      extraRows: [],
      adaptations: [],
    },
    { some, sauce },
  );
  expect(result.ok && result.ingredients).toMatchObject([{ id: 'milk', quantity: 200 }]);
});

test('a step whose ingredient was changed is marked as changed', () => {
  const dish = recipe('d', [timer('mix', 5, { uses: ['milk'] }), timer('bake', 5)], {
    ingredients: [{ id: 'milk', item: 'milk', quantity: 600, unit: 'ml' }],
  });
  const adaptations = [
    { recipe: 'd', path: 'ingredients/milk/quantity', value: 500, reason: 'Invented' },
  ];
  const { steps } = served([dish], { adaptations });
  expect(steps.map(({ stepId, changed }) => [stepId, changed])).toEqual([
    ['mix', true],
    ['bake', false],
  ]);
});
