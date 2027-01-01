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
  cooking: 1,
  eatAfterMinutes: 30,
  pace: 1,
};
const recipe = {
  ...{ id: 'dish', serves: 4 },
  ingredients: [{ id: 'eggs', item: 'Eggs', quantity: 4 }],
  steps: [
    { id: 'heat', setting: { mode: 'fan', temperature: 180 } },
    { id: 'mix', uses: ['eggs'], detail: ['Fold gently.'], endText: 'Mixed.' },
  ],
} as unknown as Recipe;

const minutes = (length: number) => ({ planned: length, min: length, max: length });
/** What the cook's copy of the recipe's mixing step has to carry. */
const carried = {
  ingredients: [{ id: 'eggs', item: 'Eggs', quantity: 2 }],
  method: ['Fold gently.'],
  endText: 'Mixed.',
};
const step = (id: string, over: Partial<CookStep> = {}): CookStep => ({
  ...{ id: `dish/${id}`, recipeId: 'dish', text: id, kind: 'action', status: 'done' },
  ...(id === 'mix' ? carried : {}),
  ...{ start: at(0), end: at(5), changed: false, estimated: false },
  ...over,
});
const state = (steps: CookStep[], over: Partial<CookState> = {}) =>
  ({
    steps,
    unconfirmed: [],
    alerts: [],
    problems: [],
    degraded: false,
    rules: {},
    now: at(0),
    ...over,
  }) as unknown as CookState;
const moment = (minute: number, over: Partial<Moment> = {}): Moment => ({
  ...{ minute, state: state([]), sounded: [], marked: [], skipped: [] },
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
  const missing = { first: state([step('mix', { ingredients: [{ id: 'eggs', item: 'Eggs' }] })]) };
  const dropped = { first: state([step('mix', { ingredients: [] })]) };
  for (const id of ['amounts-kept', 'amounts-follow-eaters']) {
    expect(wrong(id, missing), id).toHaveLength(1);
    expect(wrong(id, dropped), id).toHaveLength(1);
  }
});

test('a step that has lost its method or its end text is caught', () => {
  const lost = (over: Partial<CookStep>) =>
    wrong('instructions-carried', { first: state([step('mix', over)]) });
  expect(lost({})).toEqual([]);
  expect(lost({ method: [] })).toHaveLength(1);
  expect(lost({ endText: 'Something else.' })).toHaveLength(1);
});

test("at the cook's own pace the order is the one listed, and hand steps have no times", () => {
  const ownPace = { rules: { pace: 'own' } } as unknown as Partial<CookState>;
  const listed = state([step('heat', { start: at(3) }), step('mix', { start: at(1) })], ownPace);
  expect(wrong('written-order', { first: listed })).toEqual([]);
  const swapped = state([step('mix'), step('heat')], ownPace);
  expect(wrong('written-order', { first: swapped })).toHaveLength(1);
  expect(
    wrong('hands-not-doubled', { first: state([step('heat'), step('chop')], ownPace) }),
  ).toEqual([]);
});

test('more hand steps at once than people cooking is caught', () => {
  const together = state([step('heat'), step('chop')]);
  expect(wrong('hands-not-doubled', { first: together })).toHaveLength(1);
  expect(wrong('hands-not-doubled', { first: together, meal: { ...meal, cooking: 2 } })).toEqual(
    [],
  );
  const inTurn = state([step('heat'), step('chop', { start: at(5), end: at(10) })]);
  expect(wrong('hands-not-doubled', { first: inTurn })).toEqual([]);
  const timer = state([step('heat'), step('chop', { kind: 'fixed' })]);
  expect(wrong('hands-not-doubled', { first: timer })).toEqual([]);
});

test('a timer that ends without a word is caught', () => {
  const bake = step('bake', { kind: 'fixed', end: at(20) });
  const first = state([bake]);
  const after = (sounded: Moment['sounded'], now = at(20)) =>
    moment(20, { state: state([bake], { now }), sounded });
  expect(wrong('timer-end-told', { first, moments: [after([])] })).toHaveLength(1);
  expect(wrong('timer-end-told', { first, moments: [after([alert('dish/bake')])] })).toEqual([]);
  // An alert as the timer starts is not word of its end.
  const early = after([alert('dish/bake')], at(1));
  expect(wrong('timer-end-told', { first, moments: [early, after([])] })).toHaveLength(1);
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

test('an added timer of the wrong length, or one that rings late or twice, is caught', () => {
  const adding = { ...meal, addsTimer: { atMinute: 2, text: 'Tea', minutes: 5 } };
  const timer = (end: number) => step('tea', { id: 'timer-1', kind: 'fixed', end: at(end) });
  const added = { id: 'timer-1', minute: 2 };
  const when = (end: number) => moment(2, { state: state([timer(end)], { now: at(2) }) });
  const rings = (minute: number) => moment(minute, { sounded: [alert('timer-1')] });
  const cooked = (...moments: Moment[]) =>
    wrong('added-timer-rings', { meal: adding, added, moments });
  expect(cooked(when(7), rings(7))).toEqual([]);
  expect(cooked(when(9), rings(7))).toHaveLength(1);
  expect(cooked(when(7), rings(8))).toHaveLength(1);
  expect(cooked(when(7), rings(7), rings(8))).toHaveLength(1);
  expect(cooked(when(7))).toHaveLength(1);
  expect(wrong('added-timer-rings', { meal: adding })).toHaveLength(1);
});

test('a skipped sear that nothing warns of, or a warning that stays, is caught', () => {
  const skipping = { ...meal, skips: ['dish/sear'] };
  const problems = [{ kind: 'not-seared', stepIds: ['dish/sear', 'dish/roast'] }];
  const warned = { state: state([], { problems } as unknown as Partial<CookState>) };
  const skip = (over: Partial<Moment>) => moment(1, { skipped: ['dish/sear'], ...over });
  const sears = (over: Partial<Moment>) => moment(3, { marked: ['dish/sear'], ...over });
  const cooked = (...moments: Moment[]) =>
    wrong('skipped-sear-warned', { meal: skipping, moments });
  expect(cooked(skip(warned), moment(2, warned), sears({}))).toEqual([]);
  expect(cooked(skip({}), moment(2, warned), sears({}))).toHaveLength(1);
  expect(cooked(skip(warned), moment(2, warned), sears(warned))).toHaveLength(1);
  expect(cooked(skip(warned), moment(2, warned))).toHaveLength(1);
  expect(cooked(moment(1))).toHaveLength(1);
});
