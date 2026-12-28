import { describe, expect, test } from 'vitest';
import { foodSafety, kitchen, plan } from '../../../../tests/fixtures/index.ts';
import { recipe, served, serving, timer } from '../../../../tests/fixtures/invent.ts';
import { buildTimeline } from '../timeline/build.ts';
import type { Plan, Probe, Recipe, RecipeMap, Step } from '../types.ts';
import { validatePlan } from './documents.ts';

const KNOWN_FOOD = Object.keys(foodSafety.foods)[0];
const meat: Probe = { place: 'middle', target: 75, safeMinimum: 75 };
const probed = (id: string, more: Partial<Step> = {}): Step => ({
  id,
  text: id,
  kind: 'probe',
  minutes: 30,
  probes: [meat],
  ...more,
});
const planFor = (dish: Recipe, changes: Record<string, unknown> = {}): Plan => ({
  ...plan,
  courses: plan.courses.slice(0, 1).map((course) => ({ ...course, dishes: [dish.id] })),
  choices: {},
  extraRows: [],
  adaptations: Object.entries(changes).map(([path, value]) => ({
    recipe: dish.id,
    path,
    value,
    reason: 'Invented',
  })),
});
const accepts = (dish: Recipe, changes: Record<string, unknown>) =>
  validatePlan(planFor(dish, changes), { recipes: { [dish.id]: dish }, foodSafety }).ok;

describe('a change cannot go round a safe minimum', () => {
  const dish = recipe('d', [probed('roast'), timer('carve', 5)], {
    choices: [
      {
        id: 'x',
        label: 'X',
        options: [
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B' },
        ],
      },
    ],
  });
  const air = { place: 'air', target: 30, safeMinimum: 20 };

  test.each<[string, Record<string, unknown>]>([
    ['by adding a probe that could finish first', { 'steps/roast/probes': [meat, air] }],
    ['by calling it another food', { 'steps/roast/probes/0/food': KNOWN_FOOD }],
    ['by limiting the check to an option', { 'steps/roast/when': { x: 'b' } }],
  ])('%s', (_, changes) => {
    expect(accepts(dish, changes)).toBe(false);
  });

  test('a probe can be added when every probe must reach its target', () => {
    const changes = { 'steps/roast/probes': [meat, air], 'steps/roast/allProbes': true };
    expect(accepts(dish, changes)).toBe(true);
  });
});

describe('every batch keeps its check', () => {
  const batches = (more: Partial<Step>) => recipe('d', [timer('fill', 5, more), probed('fry')]);
  const written = batches({ repeat: { times: 3, with: ['fry'] } });

  test('the check cannot be taken out of the batches, nor batches added without it', () => {
    expect(accepts(written, { 'steps/fill/repeat/with': [] })).toBe(false);
    expect(accepts(batches({}), { 'steps/fill/repeat': { times: 3 } })).toBe(false);
  });

  test('the number of batches can change, down to one', () => {
    expect(accepts(written, { 'steps/fill/repeat/times': 5 })).toBe(true);
    expect(accepts(written, { 'steps/fill/repeat': null })).toBe(true);
  });

  test('one check after all the batches is allowed if it was written that way', () => {
    const together = batches({ repeat: { times: 3 } });
    expect(accepts(together, { 'steps/fill/repeat/times': 4 })).toBe(true);
  });
});

describe('the food-safety table', () => {
  const [food = '', { minimum } = { minimum: 0 }] = Object.entries(foodSafety.foods)[0] ?? [];
  const checked = (target: number) =>
    recipe('d', [probed('roast', { probes: [{ place: 'middle', food, target }] })]);
  const all = (dish: Recipe): RecipeMap => ({ [dish.id]: dish });
  const lower = { 'steps/roast/probes/0/target': minimum - 5 };

  test('applies to a recipe as the plan changes it', () => {
    const dish = checked(minimum);
    const messages = (changes: Record<string, unknown>) =>
      validatePlan(planFor(dish, changes), { recipes: all(dish), foodSafety }).errors.map(
        ({ message }) => message,
      );
    expect(messages({ 'steps/roast/probes/0/target': minimum + 5 })).toEqual([]);
    expect(messages(lower)).toEqual([expect.stringContaining('below the safe minimum')]);
  });

  test('applies to a recipe the plan does not change', () => {
    const built = (target: number) =>
      buildTimeline(planFor(checked(target)), all(checked(target)), kitchen, { foodSafety });
    expect(built(minimum).ok).toBe(true);
    expect(built(minimum - 5)).toMatchObject({
      ok: false,
      errors: [{ message: expect.stringContaining('below the safe minimum') as string }],
    });
  });
});

describe('what is allowed but worth saying', () => {
  const dish = recipe('d', [probed('roast'), timer('rest', 5), timer('carve', 5)]);
  const noticesOf = (path: string, value: unknown) =>
    served([dish], { adaptations: [{ recipe: 'd', path, value, reason: 'Invented' }] }).notices;

  test('a step that no longer waits for the check', () => {
    expect(noticesOf('steps/carve/after', [])).toEqual([
      {
        kind: 'check-not-awaited',
        recipeId: 'd',
        message: 'd: “carve” no longer waits for the temperature check in “roast”.',
      },
    ]);
    expect(noticesOf('steps/rest', null)).toEqual([]);
  });

  test('a part that no step waits for', () => {
    const sauce = recipe('sauce', [timer('mix', 5)]);
    const kinds = (after?: string[]) => {
      const pie = recipe('pie', [timer('bake', 60, after ? { after } : {})], {
        parts: [{ recipe: 'sauce' }],
      });
      const result = serving([pie], {}, kitchen, [sauce]);
      return result.ok && result.timeline.notices.map(({ kind }) => kind);
    };
    expect(kinds()).toEqual(['part-not-awaited']);
    expect(kinds(['sauce/mix'])).toEqual([]);
  });
});
