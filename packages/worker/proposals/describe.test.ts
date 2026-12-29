import { adaptRecipes, valueAt } from '@cooking-assistant/core';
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
    ['Example soup: Season it', '', 'Season it. (2 minutes)\nkind: action'],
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

/** Each field of a step or an ingredient, changed by replacing the whole item. */
test.each([
  ['steps/crisp', 'after', []],
  ['steps/crisp', 'equipment', 'grill'],
  ['steps/crisp', 'setting', { mode: 'grill', temperature: 200 }],
  ['steps/crisp', 'when', { doneness: 'soft' }],
  ['steps/crisp', 'detail', ['Leave the door ajar.']],
  ['steps/crisp', 'endText', 'Take it out.'],
  ['steps/crisp', 'uses', ['bird']],
  ['steps/crisp', 'anchor', { to: 'serve' }],
  ['steps/crisp', 'repeat', { times: 2 }],
  ['steps/crisp', 'kind', 'hold'],
  ['steps/crisp', 'status', 'confirmed'],
  ['steps/roast', 'allProbes', false],
  ['steps/roast', 'probes', []],
  ['ingredients/bird', 'note', 'Out of the fridge an hour before.'],
  ['ingredients/bird', 'optional', true],
  ['ingredients/bird', 'scales', true],
])('replacing the whole of %s shows a new %s', (path, field, value) => {
  const recipe = recipes['example-roast'];
  if (!recipe) throw new Error('There is no example roast');
  const old = valueAt(recipe, path) as Record<string, unknown>;
  expect(old[field]).not.toEqual(value);
  const { before, after } = shown('example-roast', path, { ...old, [field]: value });
  expect(before.split('\n')).toHaveLength(2);
  expect(after.split('\n')).toHaveLength(2);
  expect(before).not.toBe(after);
});

test('a step replaced whole says what differs, and what leaving its order out means', () => {
  const recipe = recipes['example-roast'];
  const step = recipe?.steps.find(({ id }) => id === 'crisp');
  const { before, after } = shown('example-roast', 'steps/crisp', { ...step, after: [] });
  const headline = 'Turn the oven up to crisp the skin. (10 minutes)';
  expect(after).toBe(`${headline}\nstarts after: nothing`);
  expect(before).toBe(`${headline}\nstarts after: the step before it, if there is one`);
});

test('taking away what a step waits for does not read as no change', () => {
  const { before, after } = shown('example-soup', 'steps/simmer/after', []);
  expect(before).not.toBe(after);
  expect(after).toBe('nothing');
});

test('hands-on time swapped for the same length of waiting is shown', () => {
  const step = { id: 'prep', text: 'Season it.', kind: 'action', activeMinutes: 15 };
  const { activeMinutes, ...rest } = step;
  const wait = { ...rest, kind: 'fixed', minutes: activeMinutes };
  const recipe = recipes['example-roast'];
  if (!recipe) throw new Error('There is no example roast');
  const having = (one: object) => ({ ...recipe, steps: [one] }) as typeof recipe;
  const change = { recipe: recipe.id, path: 'steps/prep', value: wait };
  expect(describeChange(change, having(step), having(wait))).toMatchObject({
    before: 'Season it. (15 minutes)\nhands-on time: 15 minutes\nkind: action\ntime: not set',
    after: 'Season it. (15 minutes)\nhands-on time: not set\nkind: fixed\ntime: 15 minutes',
  });
});
