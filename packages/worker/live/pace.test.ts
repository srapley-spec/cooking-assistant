/** A cook of one dish on the Worker: it starts nothing, moves nothing and says nothing by itself. */
import { genericKitchen, type LiveStep } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { markStep } from './changes.ts';
import { cookAlerts } from './cook-alerts.ts';
import { startStep } from './pace.ts';
import { newRecord, type CookSeed, type LiveRecord } from './record.ts';
import { running } from './running.ts';
import { buildState } from './state.ts';
import { later, MINUTE } from './time.ts';

const NOW = '2027-01-03T12:00:00.000Z';
const at = (minutes: number) => later(NOW, minutes * MINUTE);
const step = (id: string, [start, end]: [number, number], over: Partial<LiveStep> = {}) =>
  ({
    ...{ id, recipeId: 'cake', text: `Do ${id}`, start: at(start), end: at(end) },
    ...{ kind: 'action', changed: false },
    minutes: { planned: end - start, min: end - start, max: end - start },
    ...over,
  }) as LiveStep;

const heat = step('heat', [0, 15], { kind: 'fixed', endText: 'The oven is hot' });
const mix = step('mix', [0, 15]);
const bake = step('bake', [15, 65], { kind: 'fixed', after: ['heat', 'mix'] });
const cool = step('cool', [65, 75], {
  ...{ kind: 'hold', after: ['bake'] },
  minutes: { planned: 40, min: 10, max: 120 },
});
const roast = step('roast', [0, 90], {
  ...{ kind: 'probe', recipeId: 'beef' },
  probes: [{ number: 1, label: 'Beef', target: 55 }],
});
const carve = step('carve', [90, 95], { recipeId: 'beef', after: ['roast'] });

const seed = (steps: LiveStep[], over: Partial<CookSeed> = {}): CookSeed => ({
  ...{ id: 'cook', plan: null, pins: {}, mode: 'away', courses: [], steps, pace: 'own' },
  ...{ prep: [], prepOnly: false, kitchen: genericKitchen, hotHolding: null },
  ...over,
});
const cake = newRecord(seed([heat, mix, bake, cool]), NOW);
/** Stores with nothing in them: no probe has said anything and no alert has been heard. */
const empty = (answers: Record<string, unknown>) =>
  new Proxy({}, { get: (_, name: string) => () => (name in answers ? answers[name] : []) });
const readings = empty({ latest: undefined }) as never as { thinned: () => [] };
const stores = { readings, log: empty({ has: false }) } as never as Parameters<
  typeof buildState
>[1];
const live = (record: LiveRecord, minute: number) => running(record, readings, at(minute));
const state = (record: LiveRecord, minute: number) =>
  buildState(live(record, minute), stores, at(minute));
const statuses = (record: LiveRecord, minute: number) =>
  Object.fromEntries(state(record, minute).steps.map(({ id, status }) => [id, status]));
const start = (record: LiveRecord, stepId: string, minute: number, begin = true) =>
  startStep(record, { stepId, start: begin }, at(minute));
const done = (record: LiveRecord, stepId: string, minute: number) =>
  markStep(
    record,
    { stepId, mark: 'done', by: 'sam', actor: 'person' },
    { now: at(minute), readings },
  );
const stepOf = (record: LiveRecord, id: string, minute: number) =>
  state(record, minute).steps.find((one) => one.id === id);

test('left alone for hours, nothing is due, late or announced, and nothing is behind', () => {
  const later = state(cake, 300);
  expect(later.steps.map(({ status }) => status)).toEqual(Array(4).fill('not-started'));
  expect(later.alerts).toEqual([]);
  expect(later.unconfirmed).toEqual([]);
  expect(later).toMatchObject({ behindMinutes: 0, problems: [] });
  expect(later.rules.pace).toBe('own');
});

test('a timer runs from when it is started, for as long as the recipe says', () => {
  const begun = start(cake, 'bake', 40);
  expect(stepOf(begun, 'bake', 41)).toMatchObject({
    ...{ status: 'under-way', start: at(40), end: at(90), startedAt: at(40) },
  });
  expect(statuses(begun, 90).bake).toBe('due');
  const alerts = cookAlerts(live(begun, 41), readings as never);
  expect(alerts.map(({ at: time, stepIds }) => [time, stepIds])).toEqual([[at(90), ['bake']]]);
});

test('a timer started before what comes first is finished still runs from then', () => {
  expect(stepOf(start(cake, 'bake', 5), 'bake', 6)).toMatchObject({
    ...{ status: 'under-way', start: at(5), end: at(55) },
  });
});

test('something kept or cooled runs for the least the recipe says', () => {
  expect(stepOf(start(cake, 'cool', 100), 'cool', 101)).toMatchObject({ end: at(110) });
});

test('the list keeps its order whatever is started or finished', () => {
  const order = (record: LiveRecord, minute: number) =>
    state(record, minute).steps.map(({ id }) => id);
  const planned = order(cake, 0);
  const late = start(done(start(cake, 'bake', 200), 'mix', 201), 'heat', 230);
  expect(order(late, 231)).toEqual(planned);
});

test('finishing one step by hand moves no other', () => {
  const marked = done(cake, 'mix', 50);
  expect(stepOf(marked, 'bake', 51)).toMatchObject({ start: bake.start, end: bake.end });
  expect(statuses(marked, 51)).toMatchObject({ mix: 'done', bake: 'not-started' });
});

test('a start can be taken back, and the step is as it was', () => {
  const back = start(start(cake, 'bake', 40), 'bake', 45, false);
  expect(stepOf(back, 'bake', 46)).toMatchObject({ status: 'not-started' });
  expect(stepOf(back, 'bake', 46)).not.toHaveProperty('startedAt');
  expect(state(back, 46).alerts).toEqual([]);
});

test('starting again begins the time again', () => {
  const again = start(start(cake, 'bake', 40), 'bake', 60);
  expect(stepOf(again, 'bake', 61)).toMatchObject({ start: at(60), end: at(110) });
});

test('only a timer of a cook at its own pace can be started, and only before it is finished', () => {
  expect(() => start(cake, 'mix', 1)).toThrow('Only a timer or a roast');
  expect(() => start(cake, 'nothing', 1)).toThrow('not in this cook');
  expect(() => start(done(cake, 'bake', 1), 'bake', 2)).toThrow('already finished');
  const clock = newRecord(seed([heat, mix, bake], { pace: 'clock' }), NOW);
  expect(() => start(clock, 'bake', 1)).toThrow('by the clock');
});

test('a roast is not watched until it is started, and then waits for its probe', () => {
  const beef = newRecord(seed([roast, carve]), NOW);
  expect(statuses(beef, 200)).toEqual({ roast: 'not-started', carve: 'not-started' });
  expect(cookAlerts(live(beef, 200), readings as never)).toEqual([]);
  const begun = start(beef, 'roast', 30);
  expect(stepOf(begun, 'roast', 31)).toMatchObject({ status: 'under-way', start: at(30) });
  expect(stepOf(begun, 'roast', 31)).not.toHaveProperty('timeSet');
  expect(statuses(begun, 31).carve).toBe('not-started');
});

test('a cook by the clock is untouched: its steps fall due by themselves', () => {
  const clock = newRecord(seed([heat, mix, bake], { pace: 'clock' }), NOW);
  expect(statuses(clock, 1)).toMatchObject({ heat: 'under-way', mix: 'due' });
  expect(state(clock, 1).rules.pace).toBe('clock');
});

test('the list follows the recipe as written where the cook has that, with a new timer first', () => {
  const listed = ['mix', 'heat', 'bake', 'cool'];
  const written = newRecord(seed([heat, mix, bake, cool], { listed }), NOW);
  const order = (record: LiveRecord) => state(record, 1).steps.map(({ id }) => id);
  expect(order(written)).toEqual(listed);
  const timer = step('timer-1', [1, 6], { kind: 'fixed', recipeId: null });
  expect(order({ ...written, steps: [...written.steps, timer] })).toEqual(['timer-1', ...listed]);
});
