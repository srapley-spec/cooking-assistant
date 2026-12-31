import { describe, expect, test } from 'vitest';
import {
  currentAndNext,
  expectedSetting,
  pendingAlerts,
  isHeldUp,
  settingMatches,
  statusAmong,
  stepStatus,
} from './index.ts';
import type { CookStep, LiveStep, StepStatus } from './types.ts';

const at = (minute: number, second = 0) =>
  new Date(Date.UTC(2027, 0, 3, 12, minute, second)).toISOString();
const RULE = { overdueAfterMinutes: 2 };
const TIMINGS = { mergeWindowSeconds: 30 };

// Added by a person unless it says otherwise, so only its end is announced.
const step = (id: string, over: Partial<LiveStep> = {}): LiveStep => ({
  id,
  recipeId: null,
  text: `Do ${id}`,
  start: at(10),
  end: at(20),
  kind: 'fixed',
  changed: false,
  ...over,
});
const done = { mark: 'done', at: at(1), by: 'shared' } as const;

describe('stepStatus', () => {
  const action = step('chop', { kind: 'action' });
  const timer = step('steam');
  const probe = step('roast', { kind: 'probe' });
  test.each<[string, LiveStep, number, StepStatus]>([
    ['an action before its time', action, 9, 'not-started'],
    ['an action during its time', action, 10, 'due'],
    ['an action just past its time', action, 21, 'due'],
    ['an action long past its time', action, 22, 'overdue-unconfirmed'],
    ['a timer before its time', timer, 9, 'not-started'],
    ['a timer running', timer, 19, 'under-way'],
    ['a timer that has just ended', timer, 20, 'due'],
    ['a timer nobody confirmed', timer, 22, 'overdue-unconfirmed'],
    ['a probe later than planned but not at target', probe, 59, 'under-way'],
    ['a probe at target', { ...probe, reachedAt: at(15) }, 15, 'due'],
  ])('%s', (_name, subject, minute, status) => {
    expect(stepStatus(subject, at(minute), undefined, RULE)).toBe(status);
  });

  test.each(['done', 'skipped'] as const)('a mark of %s wins at any time', (mark) => {
    expect(stepStatus(timer, at(59), { ...done, mark }, RULE)).toBe(mark);
  });
});

describe('pendingAlerts', () => {
  test('an action is announced when it starts, a timer when it ends', () => {
    const alerts = pendingAlerts(
      [step('timer', { endText: 'Take it out' }), step('chop', { kind: 'action' })],
      {},
      TIMINGS,
    );
    expect(alerts.map(({ at: time, text }) => [time, text])).toEqual([
      [at(10), 'Do chop.'],
      [at(20), 'Take it out.'],
    ]);
  });

  test('those within the window become one, measured from the first', () => {
    const ending = (id: string, second: number) => step(id, { end: at(20, second) });
    const alerts = pendingAlerts([ending('c', 45), ending('b', 30), ending('a', 0)], {}, TIMINGS);
    expect(alerts.map(({ stepIds }) => stepIds)).toEqual([['a', 'b'], ['c']]);
    expect(alerts[0]?.text).toBe('Do a. Do b.');
  });

  test('at the same moment, what is under way is said before something else to start', () => {
    const steps = [
      step('a', { kind: 'action', start: at(20), end: at(22) }),
      step('c', { recipeId: 'other', kind: 'action', start: at(20), end: at(25), after: ['b'] }),
      step('b', { recipeId: 'other', kind: 'action', start: at(15), end: at(20) }),
    ];
    const [, both] = pendingAlerts(steps, {}, TIMINGS);
    expect(both).toMatchObject({ text: 'Do c. Do a.', stepIds: ['c', 'a'] });
  });

  test('confirming one of two merged steps keeps the alert and drops its sentence', () => {
    const steps = [step('a'), step('b')];
    const [both] = pendingAlerts(steps, {}, TIMINGS);
    const [left] = pendingAlerts(steps, { a: done }, TIMINGS);
    expect(left).toMatchObject({ id: both?.id, text: 'Do b.', stepIds: ['b'] });
    expect(pendingAlerts(steps, { a: done, b: done }, TIMINGS)).toEqual([]);
  });
});

describe('which alerts are the same one', () => {
  test('a step moved to another time is a new alert', () => {
    const id = (end: string) => pendingAlerts([step('a', { end })], {}, TIMINGS)[0]?.id;
    expect(id(at(20))).not.toBe(id(at(21)));
    expect(id(at(20))).toMatch(/^a-[0-9a-f]{16}$/);
  });

  test('the same moment written another way is the same alert', () => {
    const id = (end: string) => pendingAlerts([step('a', { end })], {}, TIMINGS)[0]?.id;
    expect(id('2027-01-03T12:27:00+00:00')).toBe(id('2027-01-03T12:27:00.000Z'));
    expect(id('2027-01-03T13:27:00+01:00')).toBe(id('2027-01-03T12:27:00.000Z'));
  });
});

describe('what pendingAlerts leaves out or adds', () => {
  test('a timer that nothing hands over to is announced when it starts, and not chased', () => {
    const planned = { recipeId: 'example' };
    const steps = [
      step('heat', planned),
      step('roast', { ...planned, after: ['heat'], start: at(20), end: at(40) }),
      step('steam', { ...planned, start: at(20, 10), end: at(30), endText: 'Take it off' }),
    ];
    const alerts = pendingAlerts(steps, {}, TIMINGS);
    expect(alerts.map(({ at: time, text, chaseText }) => [time, text, chaseText])).toEqual([
      [at(10), 'Do heat.', null],
      [at(20), 'Do heat. Do steam.', 'Do heat.'],
      [at(30), 'Take it off.', 'Take it off.'],
      [at(40), 'Do roast.', 'Do roast.'],
    ]);
    expect(new Set(alerts.map(({ id }) => id)).size).toBe(4);
  });

  test('a timer someone added is announced only at its end', () => {
    expect(pendingAlerts([step('added')], {}, TIMINGS).map(({ at: time }) => time)).toEqual([
      at(20),
    ]);
  });

  test('a probe gives no alert until it gets there, and then a device has to be told', () => {
    const probe = step('roast', { kind: 'probe' });
    expect(pendingAlerts([probe], {}, TIMINGS)).toEqual([]);
    expect(pendingAlerts([{ ...probe, reachedAt: at(15) }], {}, TIMINGS)).toMatchObject([
      { at: at(15), unpredictable: true },
    ]);
  });
});

describe('steps that wait for a probe', () => {
  const roast = step('roast', { kind: 'probe' });
  const rest = step('rest', { kind: 'hold', after: ['roast'], start: at(20), end: at(30) });
  const carve = step('carve', { kind: 'action', after: ['rest'], start: at(35), end: at(40) });
  const peas = step('peas', { end: at(30) });
  const steps = [roast, rest, carve, peas];

  test('nothing down the line is announced or called late until the probe gets there', () => {
    expect(pendingAlerts(steps, {}, TIMINGS).map(({ stepIds }) => stepIds)).toEqual([['peas']]);
    expect(statusAmong(carve, { steps, marks: {} }, at(59), RULE)).toBe('not-started');
    const reached = [{ ...roast, reachedAt: at(20) }, rest, carve, peas];
    expect(pendingAlerts(reached, {}, TIMINGS)).toHaveLength(3);
    expect(statusAmong(carve, { steps: reached, marks: {} }, at(59), RULE)).toBe(
      'overdue-unconfirmed',
    );
  });

  test('a mark on the probe step, or on one after it, settles what follows', () => {
    expect(isHeldUp(carve, steps, {})).toBe(true);
    expect(isHeldUp(carve, steps, { roast: done })).toBe(false);
    expect(isHeldUp(carve, steps, { rest: done })).toBe(false);
    expect(statusAmong(carve, { steps, marks: { carve: done } }, at(59), RULE)).toBe('done');
  });

  test('skipping a step after the probe settles nothing, and skipping the probe step does', () => {
    const skipped = { ...done, mark: 'skipped' } as const;
    expect(isHeldUp(carve, steps, { rest: skipped })).toBe(true);
    expect(isHeldUp(carve, steps, { roast: skipped })).toBe(false);
  });
});

const shown = (id: string, status: StepStatus, over: Partial<LiveStep> = {}): CookStep => ({
  ...step(id, over),
  status,
  estimated: false,
});

describe('currentAndNext', () => {
  test('what is late comes before what is due, and both before what is running', () => {
    const running = shown('running', 'under-way');
    const due = shown('due', 'due');
    const late = shown('late', 'overdue-unconfirmed');
    const next = shown('next', 'not-started', { start: at(30) });
    const later = shown('later', 'not-started', { start: at(40) });
    expect(currentAndNext([later, running, due, late, next])).toEqual({ current: late, next });
    expect(currentAndNext([running, due]).current).toBe(due);
  });

  test('with nothing left, there is neither', () => {
    expect(currentAndNext([shown('a', 'done'), shown('b', 'skipped')])).toEqual({
      current: null,
      next: null,
    });
  });
});

describe('ovens', () => {
  const setting = { mode: 'fan', temperature: 160 };
  const using = (id: string, status: StepStatus, temperature: number, start: string) =>
    shown(id, status, { equipment: 'main-oven', setting: { ...setting, temperature }, start });

  test('the step under way that started last decides the setting', () => {
    const steps = [
      using('early', 'under-way', 160, at(1)),
      using('late', 'under-way', 200, at(5)),
      using('future', 'not-started', 90, at(9)),
    ];
    expect(expectedSetting(steps, 'main-oven')?.temperature).toBe(200);
    expect(expectedSetting(steps, 'small-oven')).toBeNull();
  });

  test.each([
    ['nothing reported', null, setting, null],
    ['nothing expected', { ...setting, on: true }, null, null],
    ['the same', { ...setting, on: true }, setting, true],
    ['off', { ...setting, on: false }, setting, false],
    ['another mode', { mode: 'grill', temperature: 160, on: true }, setting, false],
    ['no set temperature given', { mode: 'fan', on: true }, setting, null],
    ['another mode, no temperature given', { mode: 'grill', on: true }, setting, false],
    ['only a temperature asked for', { ...setting, on: true }, { temperature: 160 }, true],
  ])('%s', (_name, reported, expected, matches) => {
    expect(settingMatches(reported, expected)).toBe(matches);
  });
});
