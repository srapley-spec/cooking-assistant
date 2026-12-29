import { adaptRecipes } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { recipes } from '../../../tests/fixtures/index.ts';
import { describeChange } from './describe.ts';

function shown(recipe: string, path: string, value: unknown) {
  const change = { recipe, path, value };
  const { recipes: adapted } = adaptRecipes(recipes, [{ ...change, reason: '' }]);
  const [before, after] = [recipes[recipe], adapted[recipe]];
  if (!before || !after) throw new Error(`There is no recipe called ${recipe}`);
  return describeChange(change, before, after);
}

test.each([
  [
    'a time',
    ['example-roast', 'steps/crisp/minutes', 1],
    ['Example roast bird: Turn the oven up to crisp the skin: time', '10 minutes', '1 minute'],
  ],
  [
    'a range of times',
    ['example-roast', 'steps/roast/minutes', { min: 90, max: 120 }],
    [
      'Example roast bird: Roast until both probes reach target: time',
      '100 to 130 minutes',
      '90 to 120 minutes',
    ],
  ],
  [
    'a temperature',
    ['example-roast', 'steps/roast/probes/0/target', 78],
    [
      'Example roast bird: Roast until both probes reach target: thickest part of the thigh: target temperature',
      '75°C',
      '78°C',
    ],
  ],
  [
    'a quantity, with its unit',
    ['example-soup', 'ingredients/stock/quantity', 900],
    ['Example soup: stock: quantity', '800 ml', '900 ml'],
  ],
  [
    'an ingredient taken out',
    ['example-soup', 'ingredients/leeks', null],
    ['Example soup: leeks', '3 leeks', ''],
  ],
  [
    'a step put in',
    [
      'example-soup',
      'steps/season',
      { id: 'season', text: 'Season it.', kind: 'action', activeMinutes: 2 },
    ],
    ['Example soup: Season it', '', 'Season it. (2 minutes)'],
  ],
  [
    'a whole setting',
    ['example-roast', 'steps/crisp/setting', { mode: 'fan', temperature: 220 }],
    [
      'Example roast bird: Turn the oven up to crisp the skin: setting',
      'mode: fan, temperature: 200°C',
      'mode: fan, temperature: 220°C',
    ],
  ],
] as const)('%s reads as a person would say it', (_, [recipe, path, value], [title, was, now]) => {
  expect(shown(recipe, path, value)).toMatchObject({ title, before: was, after: now });
});

test('a change inside a step is about that step', () => {
  expect(shown('example-soup', 'steps/simmer/minutes', 5).target).toEqual({
    level: 'step',
    id: 'example-soup/simmer',
  });
  expect(shown('example-soup', 'serves', 6).target).toEqual({
    level: 'recipe',
    id: 'example-soup',
  });
});
