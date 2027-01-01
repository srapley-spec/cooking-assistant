/** Each check fails when what it is about goes wrong, shown on a cook written out by hand. */
import type { CookState, CookStep, Recipe } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { checks } from './checks.ts';
import type { Meal } from './meals.ts';
import type { Moment, Transcript } from './transcript.ts';

const at = (minute: number) => new Date(Date.UTC(2031, 0, 5, 9, minute)).toISOString();
const meal: Meal = {
  ...{ id: 'm', kind: 'k', says: '', dishes: ['dish'] },
  eating: 2,
  eatAfterMinutes: 30,
  pace: 1,
};
const recipe = {
  ...{ id: 'dish', serves: 4 },
  ingredients: [{ id: 'eggs', item: 'Eggs', quantity: 4 }],
  steps: [{ id: 'heat', setting: { mode: 'fan', temperature: 180 } }, { id: 'mix' }],
} as unknown as Recipe;

const minutes = (length: number) => ({ planned: length, min: length, max: length });
const step = (id: string, over: Partial<CookStep> = {}): CookStep =>
  ({
    ...{ id: `dish/${id}`, recipeId: 'dish', text: id, kind: 'action', status: 'done' },
    ...{ start: at(0), end: at(5), changed: false, estimated: false },
    ...over,
  }) as CookStep;
const state = (steps: CookStep[], over: Partial<CookState> = {}) =>
  ({
    steps,
    unconfirmed: [],
    alerts: [],
    degraded: false,
    now: at(0),
    ...over,
  }) as unknown as CookState;
const moment = (minute: number, over: Partial<Moment> = {}): Moment => ({
  ...{ minute, state: state([]), sounded: [], marked: [] },
  ...over,
});
const cook = (over: Partial<Transcript>): Transcript => ({
  ...{ meal, recipes: [recipe], first: state([]), moments: [], crossed: {}, finishStatus: 200 },
  ...over,
});
const wrong = (id: string, over: Partial<Transcript>) => checks[id]?.(cook(over)) ?? [];
const eggs = (quantity: number) => ({ id: 'eggs', item: 'Eggs', quantity });
const alert = (...stepIds: string[]) => ({
  id: 'a',
  text: 'Now',
  due: at(0),
  stepIds,
  spokenBy: null,
});

test('a cook with nothing wrong passes every check', () => {
  for (const id of Object.keys(checks)) expect(wrong(id, {}), id).toEqual([]);
});

test('amounts are held to what is written, or to the number eating', () => {
  const shows = (quantity: number) => ({
    first: state([step('mix', { ingredients: [eggs(quantity)] })]),
  });
  expect(wrong('amounts-kept', shows(4))).toEqual([]);
  expect(wrong('amounts-kept', shows(2))).toHaveLength(1);
  expect(wrong('amounts-follow-eaters', shows(2))).toEqual([]);
  expect(wrong('amounts-follow-eaters', shows(4))).toHaveLength(1);
});

test('the order of one dish and the needs of a step are held to the recipe', () => {
  const late = step('heat', { start: at(3) });
  const early = step('mix', { start: at(1), after: ['dish/heat'] });
  expect(wrong('written-order', { first: state([late, early]) })).toHaveLength(1);
  expect(wrong('needs-first', { first: state([late, early]) })).toHaveLength(1);
  expect(
    wrong('written-order', { first: state([step('heat'), step('mix', { start: at(5) })]) }),
  ).toEqual([]);
});

test('an oven step that has lost its setting is caught', () => {
  expect(wrong('oven-setting', { first: state([step('heat')]) })).toHaveLength(1);
  const kept = step('heat', { setting: { mode: 'fan', temperature: 180 } });
  expect(wrong('oven-setting', { first: state([kept]) })).toEqual([]);
});

test('a warning about the kitchen, and alerts that should not come, are caught', () => {
  const quiet = moment(1, { state: state([], { degraded: true }) });
  expect(wrong('no-kitchen-warning', { moments: [quiet] })).toHaveLength(1);
  const first = state([step('mix'), step('heat', { kind: 'fixed' })]);
  const sounds = (...stepIds: string[]) => moment(1, { sounded: [alert(...stepIds)] });
  expect(wrong('alerts-for-timers-only', { first, moments: [sounds('dish/mix')] })).toHaveLength(1);
  expect(
    wrong('alerts-for-timers-only', { first, moments: [sounds('dish/mix', 'dish/heat')] }),
  ).toEqual([]);
  const thrice = [sounds('dish/heat'), sounds('dish/heat'), sounds('dish/heat')];
  expect(wrong('alert-said-once', { moments: thrice })).toHaveLength(1);
  expect(wrong('alert-said-once', { moments: thrice.slice(1) })).toEqual([]);
});

test('a timer that runs early, or short, is caught', () => {
  const mix = step('mix', { status: 'due' });
  const bake = step('bake', {
    kind: 'fixed',
    status: 'under-way',
    after: ['dish/mix'],
    minutes: minutes(20),
  });
  const running = moment(1, { state: state([mix, bake]) });
  expect(wrong('timer-waits', { moments: [running] })).toHaveLength(1);
  expect(wrong('hot-pan-never-waits', { moments: [running] })).toHaveLength(1);
  const marks = (minute: number, id: string) => moment(minute, { marked: [`dish/${id}`] });
  const first = state([mix, bake]);
  expect(
    wrong('timers-run-full', { first, moments: [marks(5, 'mix'), marks(15, 'bake')] }),
  ).toHaveLength(1);
  expect(
    wrong('timers-run-full', { first, moments: [marks(5, 'mix'), marks(25, 'bake')] }),
  ).toEqual([]);
});

test('a probe nobody heard about, and a rest cut short, are caught', () => {
  const crossed = { 'dish/roast': 10 };
  const rest = step('rest', { kind: 'hold', after: ['dish/roast'], minutes: minutes(20) });
  const first = state([step('roast', { kind: 'probe' }), rest]);
  const marks = (minute: number, id: string) => moment(minute, { marked: [`dish/${id}`] });
  const told = moment(11, { sounded: [alert('dish/roast')], marked: ['dish/roast'] });
  expect(wrong('probe-ends-step', { crossed, first, moments: [marks(20, 'roast')] })).toHaveLength(
    2,
  );
  expect(wrong('probe-ends-step', { crossed, first, moments: [told] })).toEqual([]);
  expect(wrong('meat-rests', { crossed, first, moments: [told, marks(20, 'rest')] })).toHaveLength(
    1,
  );
  expect(wrong('meat-rests', { crossed, first, moments: [told, marks(31, 'rest')] })).toEqual([]);
});

test('a late meal, and a cook that does not end, are caught', () => {
  expect(wrong('on-time', { moments: [moment(41)] })).toHaveLength(1);
  expect(wrong('on-time', { moments: [moment(40)] })).toEqual([]);
  const open = moment(1, {
    state: state([step('mix', { status: 'due' })], { unconfirmed: ['dish/mix'] }),
  });
  expect(wrong('finishes', { moments: [open], finishStatus: 409 })).toHaveLength(3);
});
