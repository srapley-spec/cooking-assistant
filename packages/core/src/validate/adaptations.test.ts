import { describe, expect, test } from 'vitest';
import { foodSafety, kitchen, plan } from '../../../../tests/fixtures/index.ts';
import { recipe, served, serving, timer } from '../../../../tests/fixtures/invent.ts';
import { adaptRecipes } from '../meal/adapt.ts';
import { losesSafety } from '../meal/safety.ts';
import { buildTimeline } from '../timeline/build.ts';
import type { Plan, Probe, Recipe, RecipeMap, Step } from '../types.ts';
import { validatePlan } from './documents.ts';
import { validateRecipe } from './recipe.ts';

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
  const [food = '', { minimum = 0 } = {}] = Object.entries(foodSafety.foods)[0] ?? [];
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

const [joint = ''] = Object.entries(foodSafety.foods).find(([, { sear }]) => sear) ?? [];
const beefRoast = (more: Partial<Step> = {}) =>
  probed('roast', { probes: [{ place: 'middle', food: joint, target: 40 }], ...more });
const sear = (more: Partial<Step> = {}) => timer('sear', 5, { sears: [joint], ...more });
const twoOptions = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' },
];
const beef = (...steps: Step[]) =>
  recipe('d', steps, { choices: [{ id: 'x', label: 'X', options: twoOptions }] });
const isValid = (...steps: Step[]) => validateRecipe(beef(...steps), { foodSafety }).ok;

describe('a food that is seared instead of having a minimum', () => {
  test('can have any target once a step before it has seared it', () => {
    expect(isValid(sear(), timer('load', 5), beefRoast())).toBe(true);
    expect(isValid(timer('load', 5), beefRoast())).toBe(false);
    expect(isValid(sear({ sears: ['example-bird'] }), beefRoast())).toBe(false);
    expect(isValid(beefRoast(), sear())).toBe(false);
    expect(isValid(sear(), beefRoast({ after: [] }))).toBe(false);
    expect(isValid(beefRoast({ sears: [joint] }))).toBe(false);
  });

  test('needs the searing whatever the plan chooses', () => {
    const when = { x: 'a' };
    expect(isValid(sear({ when }), beefRoast())).toBe(false);
    expect(isValid(sear({ when }), beefRoast({ when }))).toBe(true);
    expect(isValid(sear({ when }), timer('load', 5), beefRoast({ when }))).toBe(true);
    expect(isValid(sear(), timer('load', 5, { when }), beefRoast({ after: ['load'] }))).toBe(false);
    expect(isValid(sear(), timer('load', 5, { when }), beefRoast())).toBe(true);
  });

  test('needs every step that can come just before it to wait for the searing', () => {
    const [a, b] = [{ x: 'a' }, { x: 'b' }];
    const early = timer('early', 5, { when: a, after: [] });
    expect(isValid(sear(), early, beefRoast())).toBe(false);
    expect(isValid(early, sear(), beefRoast())).toBe(true);
    const chain = [timer('one', 5, { when: a }), timer('two', 5, { when: a, after: ['one'] })];
    expect(isValid(sear(), ...chain, timer('three', 5, { when: b }), beefRoast())).toBe(true);
  });

  test('is not seared by steps that wait for each other', () => {
    const circle = [timer('p', 5, { after: ['q'] }), timer('q', 5, { after: ['p'] })];
    expect(isValid(sear(), ...circle, beefRoast())).toBe(false);
  });
});

describe('searing, for every way of making a recipe', () => {
  test('needs it for every batch, not only the first', () => {
    const repeat = { times: 2, with: ['wrap'] };
    expect(isValid(sear(), beefRoast({ repeat }), timer('wrap', 5))).toBe(true);
    expect(isValid(sear(), beefRoast({ repeat }), timer('wrap', 5, { after: [] }))).toBe(false);
  });

  test('is refused when there are too many ways of making it to check', () => {
    const many = Array.from({ length: 13 }, (_, index) => ({
      ...{ id: `c${index}`, label: 'C', options: twoOptions },
    }));
    const steps = many.map(({ id }) => timer(`in-${id}`, 5, { when: { [id]: 'a' } }));
    const withChoices = (choices: typeof many) =>
      recipe('d', [sear(), ...steps.slice(0, choices.length), beefRoast()], { choices });
    const check = (choices: typeof many) => validateRecipe(withChoices(choices), { foodSafety }).ok;
    expect(check(many.slice(0, 3))).toBe(true);
    expect(check(many)).toBe(false);
  });

  test('needs it for any mixture of options that people can have', () => {
    const steps = [
      sear({ when: { x: 'a' } }),
      timer('other', 5, { when: { x: 'b' }, after: [] }),
      beefRoast(),
    ];
    const split = [{ id: 'x', label: 'X', split: true, options: twoOptions }];
    expect(validateRecipe(recipe('d', steps, { choices: split }), { foodSafety }).ok).toBe(false);
  });

  test('counts a mixture only where people can have different options', () => {
    const steps = [
      sear(),
      beefRoast({ when: { x: 'a' }, repeat: { times: 2, with: ['wrap'] } }),
      timer('wrap', 5, { when: { x: 'b' }, after: [] }),
    ];
    const isValidIf = (split: boolean) => {
      const choices = [{ id: 'x', label: 'X', split, options: twoOptions }];
      return validateRecipe(recipe('d', steps, { choices }), { foodSafety }).ok;
    };
    expect(isValidIf(false)).toBe(true);
    expect(isValidIf(true)).toBe(false);
  });
});

describe('a change to a recipe that sears', () => {
  const written = beef(sear(), timer('load', 5), beefRoast());
  test.each<[string, Record<string, unknown>]>([
    ['removing the step', { 'steps/sear': null }],
    ['saying it no longer sears', { 'steps/sear/sears': null }],
    ['searing something else', { 'steps/sear/sears': ['example-bird'] }],
    ['searing for one option only', { 'steps/sear/when': { x: 'a' } }],
    ['roasting without waiting for it', { 'steps/roast/after': [] }],
    ['loading without waiting for it', { 'steps/load/after': [] }],
    ['roasting more batches than it sears', { 'steps/roast/repeat': { times: 2 } }],
  ])('a change cannot go round it by %s', (_, changes) => {
    expect(accepts(written, changes)).toBe(false);
    const after = adaptRecipes({ d: written }, planFor(written, changes).adaptations ?? []);
    expect(after.errors).toEqual([]);
    expect(losesSafety(written, after.recipes.d ?? written)).not.toEqual([]);
  });

  test.each<[string, Record<string, unknown>]>([
    ['removed', { 'steps/sear': null }],
    ['changed to sear nothing', { 'steps/sear/sears': null }],
    ['kept for one option only', { 'steps/sear/when': { x: 'a' } }],
  ])('the searing cannot be %s even where no probe follows it', (_, changes) => {
    expect(accepts(beef(sear(), timer('cook', 40)), changes)).toBe(false);
  });

  test('another step that says it sears does not stand in for the one that does', () => {
    const load = { ...timer('load', 5), sears: [joint], after: [] };
    expect(accepts(written, { 'steps/load': load })).toBe(false);
    const warm = { ...timer('warm', 1), sears: [joint], after: [] };
    expect(accepts(written, { 'steps/warm': warm, 'steps/roast/after': ['warm'] })).toBe(false);
  });

  test('no more batches are cooked for each searing', () => {
    const repeat = { times: 3 };
    const together = beef(sear(), beefRoast({ repeat }));
    expect(accepts(together, { 'steps/roast/repeat/times': 4 })).toBe(false);
    expect(accepts(together, { 'steps/roast/repeat/times': 2 })).toBe(true);
    const each = beef(sear({ repeat: { ...repeat, with: ['roast'] } }), beefRoast());
    expect(accepts(each, { 'steps/sear/repeat/times': 4 })).toBe(true);
    const once = { 'steps/sear/repeat': null, 'steps/roast/repeat': repeat };
    expect(accepts(each, once)).toBe(false);
  });

  test('a change can set another target, or take out a step between', () => {
    expect(accepts(written, { 'steps/roast/probes/0/target': 35 })).toBe(true);
    expect(accepts(written, { 'steps/load': null })).toBe(true);
  });

  test('a food with a minimum cannot be renamed to one without', () => {
    const bird = beef(sear(), probed('roast', { probes: [{ ...meat, food: 'example-bird' }] }));
    expect(accepts(bird, { 'steps/roast/probes/0/target': 80 })).toBe(true);
    expect(accepts(bird, { 'steps/roast/probes/0/food': joint })).toBe(false);
  });
});
