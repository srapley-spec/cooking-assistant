import { describe, expect, test } from 'vitest';
import { kitchen, plan } from '../../../../tests/fixtures/index.ts';
import {
  clock,
  recipe,
  served,
  timelineOf,
  timer,
  times,
} from '../../../../tests/fixtures/invent.ts';
import type { Step } from '../types.ts';
import { findClashes } from './clashes.ts';
import { endStepAt } from './retime.ts';
import type { TimelineStep } from './types.ts';

const ROAST = 'example-roast/roast';
const { steps } = timelineOf(plan);
const at = (time: string) => `2031-01-05T${time}:00+00:00`;
const end = (rows: TimelineStep[], stepId: string, time: string, marks = {}) =>
  endStepAt(rows, kitchen, { stepId, at: at(time), marks });
const changes = (before: TimelineStep[], after: TimelineStep[]) =>
  Object.fromEntries(
    after
      .filter(
        (step, index) => step.start !== before[index]?.start || step.end !== before[index].end,
      )
      .map((step) => [step.id, [clock(step.start), clock(step.end)]]),
  );

test('on time changes nothing', () => {
  expect(end(steps, ROAST, '12:30')).toEqual(steps);
});

describe('late', () => {
  test('what waits for it starts later, and the meal when no hold has time to spare', () => {
    const late = end(steps, ROAST, '12:40');
    expect(changes(steps, late)).toEqual({
      [ROAST]: ['10:35:00', '12:40:00'],
      'example-roast/crisp': ['12:40:00', '12:55:00'],
      'example-roast/rest': ['12:55:00', '13:25:00'],
      'example-roast/carve': ['13:25:00', '13:35:00'],
    });
    expect(findClashes(late, kitchen)).toMatchObject([
      { kind: 'late', stepIds: ['example-roast/carve'], minutes: 10 },
    ]);
  });

  test('a hold gives up its spare time first', () => {
    const early = end(steps, ROAST, '12:10');
    expect(changes(steps, early)).toMatchObject({ 'example-roast/rest': ['12:25:00', '13:15:00'] });
    const crisp = end(early, 'example-roast/crisp', '12:40', { [ROAST]: { mark: 'done' } });
    expect(changes(early, crisp)).toEqual({
      'example-roast/crisp': ['12:10:00', '12:40:00'],
      'example-roast/rest': ['12:40:00', '13:15:00'],
    });
  });

  test('a marked step does not move', () => {
    const marks = { 'example-roast/crisp': { mark: 'done' } };
    expect(changes(steps, end(steps, ROAST, '12:40', marks))).toEqual({
      [ROAST]: ['10:35:00', '12:40:00'],
    });
  });
});

describe('early', () => {
  test('nothing is started too soon when there is no hold to wait in', () => {
    const cut = 'example-steamed-veg/example-steamed-carrots/cut';
    const early = end(steps, cut, '13:05');
    expect(Object.keys(changes(steps, early))).toEqual([cut]);
  });

  test('a hold stretches only as far as it can', () => {
    const early = end(steps, ROAST, '11:30');
    expect(changes(steps, early)).toMatchObject({
      'example-roast/crisp': ['11:45:00', '12:00:00'],
      'example-roast/rest': ['12:00:00', '13:15:00'],
    });
    expect(findClashes(early, kitchen)).toMatchObject([
      { kind: 'gap', stepIds: [ROAST], minutes: 15 },
    ]);
  });

  const dish = recipe('d', [
    timer('bake', 30),
    timer('glaze', 5),
    { id: 'rest', text: 'rest', kind: 'hold', minutes: 5 },
  ]);
  const { steps: rows } = served([dish]);
  const endBake = (all: TimelineStep[], time: string, marks = {}) =>
    changes(
      all,
      endStepAt(all, kitchen, { stepId: 'd/bake', at: `2031-01-05T${time}:00+01:00`, marks }),
    );

  test('a step that is marked, or due at a set time, is not brought forward', () => {
    expect(Object.keys(endBake(rows, '11:40'))).toEqual(['d/bake', 'd/glaze', 'd/rest']);
    expect(Object.keys(endBake(rows, '11:40', { 'd/glaze': { mark: 'done' } }))).toEqual([
      'd/bake',
    ]);
    const due = rows.map((step) => (step.id === 'd/glaze' ? { ...step, dueBy: step.end } : step));
    expect(Object.keys(endBake(due, '11:40'))).toEqual(['d/bake']);
  });

  test('a step marked done before it was due to start takes no time, rather than less', () => {
    expect(endBake(rows, '11:00')).toMatchObject({ 'd/bake': ['11:00:00', '11:00:00'] });
  });

  test('a step is brought forward only until its oven is busy', () => {
    const oven: Partial<Step> = { equipment: 'small-oven' };
    const rest: Step = { id: 'rest', text: 'rest', kind: 'hold', minutes: 5 };
    const timeline = served([
      recipe('a', [timer('chill', 20), timer('bake', 10, oven), rest]),
      recipe('b', [timer('bake', 10, oven), timer('cool', 25)]),
    ]);
    expect(times(timeline)).toMatchObject({
      'a/bake': ['11:45:00', '11:55:00'],
      'b/bake': ['11:25:00', '11:35:00'],
    });
    const early = endStepAt(timeline.steps, kitchen, {
      stepId: 'a/chill',
      at: '2031-01-05T11:30:00+01:00',
    });
    expect(changes(timeline.steps, early)).toEqual({
      'a/chill': ['11:25:00', '11:30:00'],
      'a/bake': ['11:35:00', '11:45:00'],
      'a/rest': ['11:45:00', '12:00:00'],
    });
  });
});

test('a step that does not exist is refused', () => {
  expect(() => end(steps, 'gone', '12:00')).toThrow('gone');
});
