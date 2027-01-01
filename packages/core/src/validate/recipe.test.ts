import { describe, expect, test } from 'vitest';
import invalid from '../../../../tests/fixtures/core/invalid-recipes.json' with { type: 'json' };
import { foodSafety, recipes } from '../../../../tests/fixtures/index.ts';
import type { Recipe } from '../types.ts';
import { validateRecipe } from './recipe.ts';

type Json = Record<string, unknown>;

/** A copy of an invented recipe with one value replaced, or removed if the new one is `null`. */
function broken(id: string, path: string, value: unknown): unknown {
  const recipe = JSON.parse(JSON.stringify(recipes[id])) as Json;
  const keys = path.split('/');
  const last = keys.pop() ?? '';
  const holder = keys.reduce<Json>((inner, key) => inner[key] as Json, recipe);
  if (value === null) Reflect.deleteProperty(holder, last);
  else holder[last] = value;
  return recipe;
}

const roast = (path: string, value: unknown) => broken('example-roast', path, value);
const messages = (json: unknown, context = {}) =>
  validateRecipe(json, context).errors.map(({ message }) => message);

test.each(Object.values(recipes))('$id is a valid recipe', (recipe) => {
  expect(validateRecipe(recipe, { recipes, foodSafety })).toEqual({ ok: true, errors: [] });
  expect(validateRecipe(recipe).ok).toBe(true);
});

test.each(invalid.cases)('refuses $name', ({ recipe, set, to, at, says, needsRecipes }) => {
  const context = needsRecipes ? { recipes } : {};
  const { ok, errors } = validateRecipe(broken(recipe, set, to), context);
  expect(ok).toBe(false);
  const here = errors.filter(({ path }) => path === at).map(({ message }) => message);
  expect(here.join('; ')).toContain(says);
});

test.each([null, undefined, 'recipe', [], {}])('refuses %j, which is not a recipe', (json) => {
  expect(validateRecipe(json).ok).toBe(false);
});

test('refuses a recipe that contains itself through another', () => {
  const butter = { ...recipes['example-butter'], parts: [{ recipe: 'example-roast' }] } as Recipe;
  const looped = { ...recipes, 'example-butter': butter };
  expect(messages(recipes['example-roast'], { recipes: looped })).toEqual([
    '"example-roast" contains itself',
  ]);
});

describe('a probe that names its food', () => {
  const FOOD = 'steps/2/probes/0';
  const probe = { place: 'thigh', target: 75, food: 'example-bird' };

  test('passes at or above that food’s minimum', () => {
    expect(messages(roast(FOOD, { ...probe, target: 70 }), { foodSafety })).toEqual([]);
  });

  test('is refused below it, by its target or its own safe minimum', () => {
    const says = 'below the safe minimum of 70 for "example-bird"';
    expect(messages(roast(FOOD, { ...probe, target: 69 }), { foodSafety })[0]).toContain(says);
    expect(messages(roast(FOOD, { ...probe, safeMinimum: 60 }), { foodSafety })[0]).toContain(says);
  });

  test('is refused when the food is unknown', () => {
    expect(messages(roast(FOOD, { ...probe, food: 'constructor' }), { foodSafety })).toEqual([
      '"constructor" is not in the food-safety table',
    ]);
  });

  test('is refused when nothing could check it, unless it has its own safe minimum', () => {
    expect(messages(roast(FOOD, probe))[0]).toContain('could not be checked');
    expect(messages(roast(FOOD, { ...probe, safeMinimum: 70 }))).toEqual([]);
  });
});

describe('the shares steps take of one thing', () => {
  const sharing = (...parts: number[]) => {
    const recipe = JSON.parse(JSON.stringify(recipes['example-roast'])) as Recipe;
    const steps = recipe.steps.map((step, at) =>
      parts[at] === undefined ? step : { ...step, uses: ['bird'], takes: { bird: parts[at] } },
    );
    return messages({ ...recipe, steps }, { recipes, foodSafety });
  };

  test('may come to all of it, written to three places or in tenths', () => {
    expect(sharing(0.667, 0.333)).toEqual([]);
    expect(sharing(0.1, 0.2, 0.7)).toEqual([]);
    expect(sharing(0.5, 0.5)).toEqual([]);
  });

  test('may not come to more than all of it', () => {
    expect(sharing(0.7, 0.7).join()).toContain('more than all of "bird"');
  });

  test('count once for a repeated step, whose share is for its batches together', () => {
    const recipe = JSON.parse(JSON.stringify(recipes['example-roast'])) as Recipe;
    const [first, ...rest] = recipe.steps;
    if (!first) throw new Error('the roast has no steps');
    const batches = (part: number) => ({ ...first, repeat: { times: 4 }, takes: { bird: part } });
    const said = (part: number) =>
      messages({ ...recipe, steps: [batches(part), ...rest] }, { recipes, foodSafety });
    expect(said(1)).toEqual([]);
    expect(said(0.5)).toEqual([]);
  });

  test('are only of something the recipe has and the step uses', () => {
    expect(messages(roast('steps/0/takes', { pepper: 0.5 })).join()).toContain(
      '"pepper" is not in this step\'s uses',
    );
    expect(messages(roast('steps/0/takes', { salt: 0.5 })).join()).toContain('no quantity');
  });
});
