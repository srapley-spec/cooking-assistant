import type { Recipe } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { plan, recipes } from '../../../../tests/fixtures/index.ts';
import { recipe, timer } from '../../../../tests/fixtures/invent.ts';
import { stepNeeds } from './step-needs.ts';

const only = (dishes: Recipe[], parts: Recipe[] = []) => ({
  meal: {
    ...{ v: 1 as const, id: 'p', date: '2031-01-05', kitchen: 'home' as const, headCount: 6 },
    courses: [
      { id: 'c', name: 'C', serveAt: '2031-01-05T12:00:00Z', dishes: dishes.map(({ id }) => id) },
    ],
  },
  all: Object.fromEntries([...dishes, ...parts].map((one) => [one.id, one])),
});

test('a part in two dishes needs, for each, only what that dish uses', () => {
  const sauce = recipe('sauce', [timer('stir', 5, { uses: ['stock'] })], {
    ingredients: [{ id: 'stock', item: 'stock', quantity: 300, unit: 'ml' }],
  });
  const dish = (id: string) => recipe(id, [timer('warm', 5)], { parts: [{ recipe: 'sauce' }] });
  const { meal, all } = only([dish('pie'), dish('stew')], [sauce]);
  const needs = stepNeeds(meal, all);
  const step = { recipeId: 'sauce', stepId: 'stir', options: [] };
  expect(needs({ ...step, dishId: 'pie' })).toHaveLength(1);
  expect(needs({ ...step, dishId: 'stew' })).toHaveLength(1);
});

test('a step for some of the people needs only their share', () => {
  const carrots = recipes['example-steamed-carrots'];
  if (!carrots) throw new Error('the fixtures hold no carrots');
  const steps = carrots.steps.map((one) =>
    one.id === 'steam-soft' ? { ...one, uses: ['carrots'] } : one,
  );
  const needs = stepNeeds(plan, { ...recipes, [carrots.id]: { ...carrots, steps } });
  const step = { recipeId: carrots.id, dishId: 'example-steamed-veg' };
  const soft = { choiceId: 'doneness', optionId: 'soft', label: 'Soft', headCount: 2 };
  expect(needs({ ...step, stepId: 'cut', options: [] })).toEqual(['600g carrots']);
  expect(needs({ ...step, stepId: 'steam-soft', options: [soft] })).toEqual(['200g carrots']);
});
