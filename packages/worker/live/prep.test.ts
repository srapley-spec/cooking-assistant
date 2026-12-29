/** What the prep block a person starts turns into, worked out by hand. */
import { genericKitchen, type LiveStep, type Marks, type PrepStep } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { addPrep, isPrepOver, joinMeal, withoutMarked } from './prep.ts';
import { lastingPart, newRecord, type CookSeed } from './record.ts';
import { running } from './running.ts';
import { later, MINUTE } from './time.ts';

const NOW = '2031-01-05T09:00:00.000Z';
const at = (minutes: number) => later(NOW, minutes * MINUTE);
const minutes = { min: 10, max: 10, planned: 10 };
const prepStep = (id: string, after: string[] = []): PrepStep => ({
  ...{ id, recipeId: 'example', dishId: 'example', courseId: 'main', stepId: id, text: id },
  ...{ kind: 'fixed', when: 'morning', after, minutes, detail: [], options: [], probes: [] },
  ...{ allProbes: false, changed: false, certainty: 'confirmed' },
});
const block = {
  ...{ id: 'a', when: 'morning' as const },
  steps: [prepStep('a'), prepStep('b', ['a']), prepStep('c', ['b']), prepStep('d', ['b', 'c'])],
};
const timed = (id: string, start: number, end: number): LiveStep => ({
  ...{ id, recipeId: 'example', text: id, start: at(start), end: at(end) },
  ...{ kind: 'fixed', changed: false },
});
const seed: CookSeed = {
  ...{ id: 'cook', plan: 'plan', pins: {}, mode: 'away', prepOnly: true, courses: [], steps: [] },
  ...{ prep: block.steps.map(({ id }) => ({ id, recipeId: 'example', text: id })) },
  ...{ kitchen: genericKitchen, hotHolding: null },
};
const skipped: Marks = { joint: { mark: 'skipped', at: NOW, by: 'shared' } };
const marked = (...ids: string[]): Marks =>
  Object.fromEntries(ids.map((id) => [id, { mark: 'done', at: NOW, by: 'shared' }]));
const at0 = (record: ReturnType<typeof newRecord>) => running(record, { thinned: () => [] }, NOW);
const afterOf = (marks: Marks) =>
  withoutMarked(block, marks).steps.map(({ id, after }) => [id, after]);

test('what waited for a step already done waits for what that step waited for', () => {
  expect(afterOf(marked('b'))).toEqual([
    ['a', []],
    ['c', ['a']],
    ['d', ['a', 'c']],
  ]);
  expect(afterOf(marked('b', 'c'))).toEqual([
    ['a', []],
    ['d', ['a']],
  ]);
});

test('a block keeps its id when its first step is done', () => {
  expect(withoutMarked(block, marked('a')).id).toBe('a');
});

test('the steps follow one another from now', () => {
  const { steps, planned } = addPrep(at0(newRecord(seed, NOW)), { block, meal: [] }, NOW);
  expect(steps.map(({ id, start }) => [id, start])).toEqual([
    ['a', at(0)],
    ['b', at(10)],
    ['c', at(20)],
    ['d', at(30)],
  ]);
  expect(planned['d']).toEqual({ start: at(30), end: at(40) });
});

test('starting a block again leaves its steps where they are', () => {
  const once = addPrep(at0(newRecord(seed, NOW)), { block, meal: [] }, NOW);
  expect(addPrep(at0(once), { block, meal: [] }, at(5))).toEqual(once);
});

test.each([
  ['another step of the cook', { steps: [timed('joint', -5, 15)], meal: false, marks: {} }, 15],
  ['the meal still to come', { steps: [timed('joint', -5, 15)], meal: true, marks: {} }, 15],
  [
    'a step already done',
    { steps: [timed('joint', -5, 15)], meal: false, marks: marked('joint') },
    0,
  ],
  [
    'a step that was skipped',
    {
      steps: [timed('joint', -5, 15)],
      meal: false,
      marks: skipped,
    },
    0,
  ],
])('prep and equipment in use by %s', (_, { steps, meal, marks }, starts) => {
  const inUse = { equipment: 'only-one' };
  const kitchen = { ...genericKitchen, equipment: [{ id: 'only-one', capacity: 1 }] };
  const others = steps.map((step) => ({ ...step, ...inUse }));
  const record = { ...newRecord({ ...seed, kitchen, steps: meal ? [] : others }, NOW), marks };
  const wanted = { ...block, steps: [{ ...prepStep('a'), ...inUse }] };
  const added = addPrep(at0(record), { block: wanted, meal: meal ? others : [] }, NOW);
  expect(added.steps.find(({ id }) => id === 'a')?.start).toBe(at(starts));
});

test('the meal joins its prep, which carries on', () => {
  const prepping = {
    ...addPrep(at0(newRecord(seed, NOW)), { block, meal: [] }, NOW),
    shiftMinutes: 5,
  };
  const meal = { ...seed, mode: 'home' as const, prepOnly: false, steps: [timed('roast', 60, 90)] };
  const joined = joinMeal({ ...prepping, marks: marked('a') }, { ...meal, id: 'other' }, at(12));
  expect(joined.steps.map(({ id }) => id)).toEqual(['a', 'b', 'c', 'd', 'roast']);
  expect(joined).toMatchObject({ id: 'cook', mode: 'home', prepOnly: false, shiftMinutes: 0 });
  expect(joined).toMatchObject({ marks: marked('a'), startedAt: NOW, heardAt: at(12) });
  expect(joined.planned).toHaveProperty('roast');
  expect(() => joinMeal(joined, meal, NOW)).toThrow('already in progress');
});

test('a prep step the plan has since given a time is not in the cook twice', () => {
  const prepping = addPrep(at0(newRecord(seed, NOW)), { block, meal: [] }, NOW);
  const joined = joinMeal(prepping, { ...seed, steps: [timed('a', 60, 90)] }, NOW);
  expect(joined.steps).toEqual(prepping.steps);
  expect(joined.planned).toEqual(prepping.planned);
});

test('only a cook of nothing but prep ends when all is marked', () => {
  const record = { ...newRecord({ ...seed, steps: [timed('a', 0, 5)] }, NOW), marks: marked('a') };
  expect(isPrepOver(record)).toBe(true);
  expect(isPrepOver({ ...record, prepOnly: false })).toBe(false);
  expect(isPrepOver({ ...record, marks: {} })).toBe(false);
  const change = { id: 'c', stepId: 'a', text: 'Marked', at: NOW, before: { mark: null } };
  expect(isPrepOver({ ...record, changes: [change] })).toBe(false);
});

test('the lasting record has prep once: with its times if it was started', () => {
  const record = newRecord({ ...seed, steps: [timed('a', 0, 5)] }, NOW);
  expect(lastingPart(at0(record)).prep.map(({ id }) => id)).toEqual(['b', 'c', 'd']);
});
