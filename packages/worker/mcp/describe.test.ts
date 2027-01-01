import { forReadingOut, type CookState, type Recipe } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import cooling from '../../../tests/contracts/i2/states/food-cooling.json';
import degraded from '../../../tests/contracts/i2/states/degraded.json';
import late from '../../../tests/contracts/i2/states/late.json';
import ownPace from '../../../tests/contracts/i2/states/own-pace.json';
import soup from '../../../tests/fixtures/recipes/example-soup.json';
import { describeCook, describeRecipe } from './describe.ts';

const say = (state: unknown, over: Partial<CookState> = {}) =>
  describeCook({ ...(state as CookState), ...over }).split('\n');

test('a late probe is told with its forecast, how sure it is, and how late the meal is', () => {
  const said = say(late);
  expect(said).toContain('The meal is running 4 minutes late.');
  expect(said).toContain(
    'Probe 1, Example roast, centre: 36°C, target 60°C. Expected at target in 15 minutes. That is a rough forecast.',
  );
  expect(say(late, { behindMinutes: 1 })).toContain('The meal is running 1 minute late.');
  expect(say(late, { behindMinutes: 0 }).join()).not.toContain('late');
});

test('food that has to stay hot for a while is told with how hot and how long', () => {
  const hold = { minimum: 60, minutes: 2 };
  const { probes: before } = late as unknown as CookState;
  const probes = before.map((probe) => ({ ...probe, value: 61, hold }));
  expect(say(late, { probes }).join()).toContain(
    'Expected to be ready in 15 minutes: it has to stay at 60°C or above for 2 minutes.',
  );
});

test('a probe with no forecast because it went quiet says to check by hand', () => {
  expect(say(degraded).join()).toContain('This reading is old: check by hand.');
});

test('a meal that could be eaten sooner is told, and that nobody has to', () => {
  expect(say(cooling, { soonerMinutes: 20 })).toContain(
    'The meal could be eaten 20 minutes sooner, if they want to move it.',
  );
  expect(say(cooling).join()).not.toContain('sooner');
});

test('how hot an oven is inside is told, when it says', () => {
  const oven = { id: 'main-oven', expected: null, matches: null };
  const reported = { on: true, at: '2027-01-03T12:06:00.000Z', measured: 186 };
  expect(say(late, { ovens: [{ ...oven, reported }] })).toContain(
    'The main oven is on and 186°C inside.',
  );
  expect(say(late, { ovens: [{ ...oven, reported: null }] }).join()).not.toContain('inside');
});

test('food that has cooled too far, and what no longer works, are told', () => {
  expect(say(cooling).join()).toContain(
    'Warning: 49°C is below the 50°C that food kept hot must stay at.',
  );
  const problem = { kind: 'gap', severity: 'clash', stepIds: [], message: 'Too early' } as const;
  expect(say(cooling, { problems: [{ ...problem, stepIds: [] }] })).toContain('Too early.');
});

test('a recipe that can be made without gluten is still said to contain it, and all of how is told', () => {
  const floury = {
    ...(soup as unknown as Recipe),
    ingredients: [
      { id: 'flour', item: 'plain flour' },
      { id: 'cube', item: 'stock cube' },
    ],
    contains: ['wheat'],
    canBeMadeFree: [{ allergen: 'gluten', swaps: [{ ingredient: 'flour', use: 'cornflour' }] }],
  };
  const said = describeRecipe(forReadingOut(floury, {}));
  expect(said).toContain('It contains gluten: wheat, plain flour. It could be made without');
  expect(said).toContain('Instead of plain flour, use cornflour.');
  expect(said).toContain('The recipe lists wheat, so make sure');
  expect(said).toContain('Read the packet for: stock cube.');
});

test('at the cook’s own pace what is next has no time: it is when the cook is ready', () => {
  const said = describeCook(ownPace as CookState);
  expect(said).toContain('Under way: Simmer the example soup on a low heat');
  expect(said).toContain('Next, when the cook is ready: Leave the example soup to cool a little.');
  expect(said).not.toContain('late');
});
