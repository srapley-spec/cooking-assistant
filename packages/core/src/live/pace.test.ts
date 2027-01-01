/** A cook of one dish, at the cook's own pace: nothing is due, and nothing is said, until begun. */
import { describe, expect, test } from 'vitest';
import {
  awaitsStart,
  currentAndNext,
  paceOf,
  pendingAlerts,
  runsByItself,
  statusAmong,
  writtenOrder,
} from './index.ts';
import type { CookStep, LiveStep, StepStatus } from './types.ts';

const at = (minute: number) => new Date(Date.UTC(2027, 0, 3, 12, minute)).toISOString();
const OWN = { overdueAfterMinutes: 2, pace: 'own' } as const;
const CLOCK = { overdueAfterMinutes: 2 };
const TIMINGS = { mergeWindowSeconds: 30 };

const step = (id: string, over: Partial<LiveStep> = {}): LiveStep => ({
  ...{ id, recipeId: 'cake', text: `Do ${id}`, start: at(10), end: at(20) },
  ...{ kind: 'action', changed: false },
  ...over,
});
const mix = step('mix');
const bake = step('bake', { kind: 'fixed', start: at(20), end: at(60), after: ['mix'] });
const begun = { ...bake, start: at(30), end: at(70), startedAt: at(30), timeSet: true as const };
const among = (steps: LiveStep[]) => ({ steps, marks: {} });

test('one dish is cooked at the cook’s own pace, more than one by the clock', () => {
  const courses = (...dishes: string[][]) => ({ courses: dishes.map((one) => ({ dishes: one })) });
  expect(paceOf(courses(['cake']))).toBe('own');
  expect(paceOf(courses(['roast', 'sprouts']))).toBe('clock');
  expect(paceOf(courses(['roast'], ['cake']))).toBe('clock');
  expect(paceOf(courses())).toBe('clock');
});

test('only what takes its own time can be started', () => {
  expect(runsByItself(mix)).toBe(false);
  expect(['fixed', 'hold', 'probe'].every((kind) => runsByItself({ kind } as LiveStep))).toBe(true);
});

test('a step waits to be started only at the cook’s own pace', () => {
  expect(awaitsStart(bake, 'own')).toBe(true);
  expect(awaitsStart(begun, 'own')).toBe(false);
  expect(awaitsStart(bake, 'clock')).toBe(false);
  expect(awaitsStart(bake, undefined)).toBe(false);
});

test('something to do by hand is never due or late, however long it has waited', () => {
  expect(statusAmong(mix, among([mix, bake]), at(59), OWN)).toBe('not-started');
  expect(statusAmong(mix, among([mix, bake]), at(59), CLOCK)).toBe('overdue-unconfirmed');
});

test('a timer does nothing until it is started, then runs and falls due whatever came before', () => {
  const steps = [mix, begun];
  expect(statusAmong(bake, among([mix, bake]), at(59), OWN)).toBe('not-started');
  expect(statusAmong(begun, among(steps), at(40), OWN)).toBe('under-way');
  expect(statusAmong(begun, among(steps), at(70), OWN)).toBe('due');
  expect(statusAmong(begun, among(steps), at(73), OWN)).toBe('overdue-unconfirmed');
});

test('a mark wins at the cook’s own pace too', () => {
  const marks = { mix: { mark: 'done', at: at(12), by: 'shared' } } as const;
  expect(statusAmong(mix, { steps: [mix], marks }, at(59), OWN)).toBe('done');
});

test('nothing is announced until it is started, and then only its end', () => {
  const own = { ...TIMINGS, pace: 'own' } as const;
  expect(pendingAlerts([mix, bake], {}, own)).toEqual([]);
  const alerts = pendingAlerts([mix, { ...begun, endText: 'Take it out' }], {}, own);
  expect(alerts.map(({ at: time, text, stepIds }) => [time, text, stepIds])).toEqual([
    [at(70), 'Take it out.', ['bake']],
  ]);
});

test('by the clock the same steps are announced as they come up', () => {
  expect(pendingAlerts([mix, bake], {}, TIMINGS).map(({ at: time }) => time)).toEqual([
    at(10),
    at(20),
    at(60),
  ]);
});

describe('the step in hand at the cook’s own pace', () => {
  const listed = (...statuses: StepStatus[]): CookStep[] =>
    statuses.map((status, index) => ({ ...step(`s${index}`), status, estimated: false }));
  const ids = (steps: CookStep[]) => {
    const { current, next } = currentAndNext(steps, 'own');
    return [current?.id ?? null, next?.id ?? null];
  };

  test('it is the first thing still to do, in the order listed, and the one after it', () => {
    expect(ids(listed('done', 'not-started', 'not-started'))).toEqual(['s1', 's2']);
  });

  test('a running timer needs nobody, so it is passed over', () => {
    expect(ids(listed('under-way', 'done', 'not-started'))).toEqual(['s2', null]);
    expect(ids(listed('under-way', 'done'))).toEqual([null, null]);
  });

  test('what waits for a running timer is passed over too, until that is finished', () => {
    const [roast, rest, gravy] = listed('under-way', 'not-started', 'not-started');
    if (!roast || !rest || !gravy) throw new Error('three steps');
    const waiting = { ...rest, after: [roast.id] };
    expect(ids([roast, waiting, gravy])).toEqual(['s2', null]);
    expect(ids([{ ...roast, status: 'done' }, waiting, gravy])).toEqual(['s1', 's2']);
  });

  test('a timer that has run out comes before anything else', () => {
    expect(ids(listed('not-started', 'skipped', 'due'))).toEqual(['s2', 's0']);
    expect(ids(listed('not-started', 'overdue-unconfirmed'))).toEqual(['s1', 's0']);
  });
});

describe('the order a recipe is written in', () => {
  const written = (id: string, stepId: string, after: string[] = [], recipeId = 'cake') => ({
    ...{ id, recipeId, stepId, after },
  });
  const cake = { steps: ['heat', 'butter', 'tin', 'mash', 'fold', 'fill'].map((id) => ({ id })) };

  test('steps planned back from the meal are listed as the recipe has them', () => {
    const timed = [
      written('cake/heat', 'heat'),
      written('cake/mash', 'mash'),
      written('cake/butter', 'butter'),
      written('cake/fold', 'fold', ['cake/mash', 'cake/butter']),
      written('cake/tin', 'tin'),
      written('cake/fill', 'fill', ['cake/fold', 'cake/tin']),
    ];
    expect(writtenOrder(timed, { cake })).toEqual(
      ['heat', 'butter', 'tin', 'mash', 'fold', 'fill'].map((id) => `cake/${id}`),
    );
  });

  test('nothing is listed before a step it waits for, however the recipe is written', () => {
    const timed = [written('cake/heat', 'heat', ['cake/fill']), written('cake/fill', 'fill')];
    expect(writtenOrder(timed, { cake })).toEqual(['cake/fill', 'cake/heat']);
  });

  test('each recipe’s steps stay together, and a step of no known recipe keeps its time', () => {
    const timed = [
      written('cake/icing/melt', 'melt', [], 'icing'),
      written('cake/heat', 'heat'),
      written('cake/icing/stir', 'stir', [], 'icing'),
      written('cake/fill', 'fill'),
    ];
    const icing = { steps: [{ id: 'melt' }, { id: 'stir' }] };
    expect(writtenOrder(timed, { cake, icing })).toEqual([
      ...['cake/icing/melt', 'cake/icing/stir', 'cake/heat', 'cake/fill'],
    ]);
    expect(writtenOrder(timed, {})).toEqual([
      ...['cake/icing/melt', 'cake/icing/stir', 'cake/heat', 'cake/fill'],
    ]);
  });
});
