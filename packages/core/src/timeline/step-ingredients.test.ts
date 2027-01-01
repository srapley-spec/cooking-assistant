/** What each step says it uses, at the amounts for this meal. */
import { expect, test } from 'vitest';
import { plan, recipes } from '../../../../tests/fixtures/index.ts';
import { recipe, served, timelineOf, timer } from '../../../../tests/fixtures/invent.ts';
import type { Ingredient, Recipe } from '../types.ts';
import type { Timeline } from './types.ts';

const used = ({ prep, steps }: Timeline, end: string) =>
  [...prep, ...steps].find(({ id }) => id.endsWith(end))?.ingredients;
const milk: Ingredient = { id: 'milk', item: 'milk', quantity: 600, unit: 'ml' };
const chain = (...ids: string[]) =>
  ids.map((id, at) => timer(id, 5, { uses: ['milk'], after: ids.slice(Math.max(0, at - 1), at) }));

test('a step says how much of each thing it uses, for the number eating', () => {
  const salt = { id: 'salt', item: 'salt', amount: 'to taste' };
  const dish = recipe('d', [timer('mix', 5, { uses: ['milk', 'salt'] }), timer('bake', 5)], {
    ingredients: [milk, salt, { id: 'flour', item: 'flour', quantity: 1 }],
  });
  const timeline = served([dish], { headCount: 3 });
  expect(used(timeline, '/mix')).toEqual([{ ...milk, quantity: 300 }, salt]);
  expect(used(timeline, '/bake')).toBeUndefined();
});

test('an amount changed for this meal is the one the step says', () => {
  const dish = recipe('d', chain('mix'), { ingredients: [milk] });
  const adaptations = [
    { recipe: 'd', path: 'ingredients/milk/quantity', value: 500, reason: 'Invented' },
  ];
  expect(used(served([dish], { adaptations }), '/mix')).toEqual([{ ...milk, quantity: 500 }]);
});

test('an amount is marked as used again after the first step that takes it', () => {
  const dish = recipe('d', chain('warm', 'mix', 'pour'), { ingredients: [milk] });
  const timeline = served([dish]);
  const shared = { ...milk, shared: true };
  expect(used(timeline, '/warm')).toEqual([shared]);
  expect(used(timeline, '/mix')).toEqual([{ ...shared, again: true }]);
  expect(used(timeline, '/pour')).toEqual([{ ...shared, again: true }]);
});

test('what is used beforehand counts as used first', () => {
  const [early, late] = chain('early', 'late');
  if (!early || !late) throw new Error('no steps');
  const dish = recipe(
    'd',
    [
      { ...early, anchor: { to: 'day-before' } },
      { ...late, anchor: { to: 'serve' } },
    ],
    {
      ingredients: [milk],
    },
  );
  const timeline = served([dish]);
  expect(timeline.prep).toHaveLength(1);
  expect(used(timeline, '/early')).toEqual([{ ...milk, shared: true }]);
  expect(used(timeline, '/late')).toEqual([{ ...milk, shared: true, again: true }]);
});

test('a part in two dishes gives each its own amounts, first time in both', () => {
  const sauce = recipe('sauce', chain('stir'), { ingredients: [milk] });
  const dish = (id: string): Recipe =>
    recipe(id, [timer('warm', 5)], { parts: [{ recipe: 'sauce' }] });
  const timeline = served([dish('pie'), dish('stew')], {}, undefined, [sauce]);
  expect(used(timeline, 'pie/sauce/stir')).toEqual([milk]);
  expect(used(timeline, 'stew/sauce/stir')).toEqual([milk]);
});

test('a step for some of the people says only their share, and shares are never “again”', () => {
  const carrots = recipes['example-steamed-carrots'];
  if (!carrots) throw new Error('the fixtures hold no carrots');
  const steps = carrots.steps.map((one) =>
    one.id.startsWith('steam') ? { ...one, uses: ['carrots'] } : one,
  );
  const at = (soft: number, crunchy: number) =>
    timelineOf(
      { ...plan, choices: { [carrots.id]: { doneness: { soft, crunchy }, glaze: 'plain' } } },
      { ...recipes, [carrots.id]: { ...carrots, steps } },
    );
  const grams = (quantity: number) => [{ id: 'carrots', item: 'carrots', quantity, unit: 'g' }];
  expect(used(at(2, 4), '/cut')).toEqual([{ ...grams(600)[0], shared: true }]);
  expect(used(at(2, 4), '/steam-soft')).toEqual(grams(200));
  expect(used(at(2, 4), '/steam')).toEqual(grams(400));
  expect(used(at(3, 3), '/steam-soft')).toEqual(grams(300));
  expect(used(at(3, 3), '/steam')).toEqual(grams(300));
});

test('a repeated step says how many batches its amount is for, and only the first is new', () => {
  const dish = recipe('d', [timer('fry', 5, { uses: ['milk'], repeat: { times: 2 } })], {
    ingredients: [milk],
  });
  const all = served([dish]).steps.map(({ ingredients }) => ingredients);
  expect(all).toEqual([[{ ...milk, batches: 2 }], [{ ...milk, batches: 2, again: true }]]);
});

test('a total is said as one on every step that shares it, also outside the batches', () => {
  const uses = ['milk'];
  const steps = [timer('first', 5, { uses }), timer('fry', 5, { uses, repeat: { times: 4 } })];
  const timeline = served([recipe('d', steps, { ingredients: [milk] })]);
  const total = { ...milk, shared: true, batches: 4 };
  expect(used(timeline, '/first')).toEqual([total]);
  expect(used(timeline, '/fry.1')).toEqual([{ ...total, again: true }]);
});

test('a step nobody needs does not count as sharing', () => {
  const choices = [
    { id: 'x', label: 'X', split: false, options: ['a', 'b'].map((id) => ({ id, label: id })) },
  ];
  const steps = [
    timer('mix', 5, { uses: ['milk'] }),
    timer('glaze', 5, { uses: ['milk'], when: { x: 'b' } }),
  ];
  const dish = recipe('d', steps, { choices, ingredients: [milk] });
  expect(used(served([dish], { choices: { d: { x: 'a' } } }), '/mix')).toEqual([milk]);
});

test('fewer batches for this meal need less, and the step says so', () => {
  const dish = recipe('d', [timer('fry', 5, { uses: ['milk'], repeat: { times: 4 } })], {
    ingredients: [milk],
  });
  const adaptations = [
    { recipe: 'd', path: 'steps/fry/repeat/times', value: 2, reason: 'Invented' },
  ];
  expect(used(served([dish], { adaptations }), '/fry.1')).toEqual([
    { ...milk, quantity: 300, batches: 2 },
  ]);
});

const sharing = (takes: number[], of: Ingredient = milk) =>
  recipe(
    'd',
    chain(...takes.map((_, at) => `s${at}`)).map((step, at) => ({
      ...step,
      takes: { milk: takes[at] ?? 1 },
    })),
    { ingredients: [of] },
  );
const shares = (timeline: Timeline, count: number) =>
  Array.from({ length: count }, (_, at) => used(timeline, `/s${at}`)?.map((one) => one.quantity));

test('a step that takes part of something says its own share, scaled with the rest', () => {
  const timeline = served([sharing([0.667, 0.333])], { headCount: 3 });
  expect(used(timeline, '/s0')).toEqual([{ ...milk, quantity: 200, part: true, of: 300 }]);
  expect(used(timeline, '/s1')).toEqual([{ ...milk, quantity: 100, part: true, of: 300 }]);
});

test('equal shares are each said, on the second step as on the first', () => {
  expect(shares(served([sharing([0.5, 0.5])]), 2)).toEqual([[300], [300]]);
});

test('shares follow an amount changed for this meal, and still come to all of it', () => {
  const adaptations = [
    { recipe: 'd', path: 'ingredients/milk/quantity', value: 480, reason: 'Invented' },
  ];
  expect(shares(served([sharing([0.667, 0.333])], { adaptations }), 2)).toEqual([[320], [160]]);
});

test('shares of eggs are whole eggs, and come to the eggs there are', () => {
  const eggs = { id: 'milk', item: 'eggs', quantity: 3 };
  // 3 eggs for 4, with 3 eating, is 2 eggs: one each, not one and a third and two thirds.
  const timeline = served([sharing([0.667, 0.333], eggs)], { headCount: 3 });
  expect(shares(timeline, 2)).toEqual([[1], [1]]);
});

test('a share so small that it comes to no eggs is left out, and the eggs go to the other step', () => {
  const eggs = { id: 'milk', item: 'eggs', quantity: 2 };
  expect(shares(served([sharing([0.8, 0.2], eggs)]), 2)).toEqual([[2], undefined]);
});

test("a repeated step's share is for its batches together, and each batch says its own", () => {
  const fry = timer('fry', 5, { uses: ['milk'], takes: { milk: 1 }, repeat: { times: 4 } });
  const dish = recipe('d', [fry], { ingredients: [milk] });
  const batch = { ...milk, quantity: 150, part: true };
  expect(used(served([dish]), '/fry.1')).toEqual([{ ...batch, of: 600 }]);
  expect(used(served([dish]), '/fry.4')).toEqual([{ ...batch, of: 600 }]);
  // Two of the four batches need half as much in all, and as much in each.
  const adaptations = [
    { recipe: 'd', path: 'steps/fry/repeat/times', value: 2, reason: 'Invented' },
  ];
  expect(used(served([dish], { adaptations }), '/fry.2')).toEqual([{ ...batch, of: 300 }]);
});

test('shares are cut among the steps for the same people, each from their own amount', () => {
  const choices = [
    { id: 'x', label: 'X', split: true, options: ['a', 'b'].map((id) => ({ id, label: id })) },
  ];
  const step = (id: string, option: string, part: number) =>
    timer(id, 5, { uses: ['milk'], when: { x: option }, takes: { milk: part } });
  const steps = [step('a1', 'a', 0.5), step('a2', 'a', 0.5), step('b1', 'b', 1)];
  const dish = recipe('d', steps, { choices, ingredients: [milk] });
  const timeline = served([dish], { headCount: 4, choices: { d: { x: { a: 2, b: 2 } } } });
  const grams = (end: string) => used(timeline, end)?.map(({ quantity }) => quantity);
  // Were the steps for the others counted too, the last of these would have nothing left to take.
  expect([grams('/a1'), grams('/a2'), grams('/b1')]).toEqual([[100], [100], [200]]);
});

test('eggs shared between batches are whole in each, and come to the eggs there are', () => {
  const eggs = { id: 'milk', item: 'eggs', quantity: 3 };
  const fry = timer('fry', 5, { uses: ['milk'], takes: { milk: 1 }, repeat: { times: 2 } });
  const timeline = served([recipe('d', [fry], { ingredients: [eggs], serves: 4 })]);
  const inBatch = (number: number) => used(timeline, `/fry.${number}`)?.map((one) => one.quantity);
  // Were each batch cut as if it were the first, both would say 2, which is 4 of 3 eggs.
  expect([inBatch(1), inBatch(2)]).toEqual([[2], [1]]);
});

test('thirds written to three places still come to all of it', () => {
  const butter = { id: 'milk', item: 'butter', quantity: 100, unit: 'g' };
  expect(shares(served([sharing([0.333, 0.333, 0.333], butter)]), 3)).toEqual([
    [33.3],
    [33.3],
    [33.4],
  ]);
  // For half as many again: 50g each, not 50, 49.9 and 50.1.
  const more = served([{ ...sharing([0.333, 0.333, 0.333], butter), serves: 4 }]);
  expect(shares(more, 3)).toEqual([[50], [50], [50]]);
});
