/** What stops a sooner meal being offered: each reason on its own. */
import type { Clash, CookState, LiveStep } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import type { LiveRecord } from './record.ts';
import { running, type RunningCook } from './running.ts';
import { soonerMinutes } from './sooner.ts';
import { MINUTE } from './time.ts';

const at = (minute: number) => new Date(Date.UTC(2026, 5, 1, 10, minute)).toISOString();
const NOW = 80;

const step = (
  id: string,
  [start, end]: [number, number],
  over: Partial<LiveStep> = {},
): LiveStep => ({
  ...{ id, recipeId: null, text: id, changed: false, kind: 'action' },
  ...{ start: at(start), end: at(end) },
  minutes: { planned: end - start, min: end - start, max: end - start },
  ...over,
});

const steps = [
  step('roast', [0, 110], { kind: 'probe', reachedAt: at(NOW) }),
  step('rest', [110, 125], { kind: 'hold', after: ['roast'], maxMinutes: 60 }),
  step('serve', [125, 130], { after: ['rest'], dueBy: at(130) }),
];

/** Food ready half an hour early, where moving the meal gives whatever `spoil` makes of it. */
function offered(spoil: (moved: RunningCook) => RunningCook, over: Partial<LiveRecord> = {}) {
  const record = {
    ...{ steps, marks: {}, changes: [], courses: [], shiftMinutes: 0, finishedAt: null },
    ...{ planned: {}, kitchen: { equipment: [], probes: 1 } },
    ...over,
  } as unknown as LiveRecord;
  const cook = running(record, { thinned: () => [] }, at(NOW));
  const state = {
    now: at(NOW),
    probes: [],
    steps: cook.steps.map((one) => ({
      ...one,
      estimated: false,
      status: one.id === 'serve' ? 'not-started' : 'due',
    })),
  } as Pick<CookState, 'now' | 'probes' | 'steps'>;
  return soonerMinutes({ ...cook, asIf: (other) => spoil(cook.asIf(other)) }, state);
}

const withTimes = (moved: RunningCook, times: Partial<RunningCook['times']>): RunningCook => ({
  ...moved,
  times: { ...moved.times, ...times },
});
const withStep = (moved: RunningCook, id: string, over: Partial<LiveStep>): RunningCook => ({
  ...moved,
  steps: moved.steps.map((one) => (one.id === id ? { ...one, ...over } : one)),
});
const clash: Clash = { kind: 'gap', severity: 'clash', stepIds: ['roast'], message: 'New' };

test('a move that works is offered in full, but never once the cook has ended', () => {
  expect(offered((moved) => moved)).toBe(30);
  expect(offered((moved) => moved, { finishedAt: at(NOW) })).toBe(0);
});

test.each<[string, (moved: RunningCook) => RunningCook]>([
  ['would leave the meal late', (moved) => withTimes(moved, { behindMinutes: 1 })],
  ['would break something', (moved) => withTimes(moved, { problems: [clash] })],
  [
    'would start a step in the past',
    (moved) =>
      withStep(moved, 'serve', { start: new Date(Date.parse(at(NOW)) - MINUTE).toISOString() }),
  ],
  ['would cut a rest short', (moved) => withStep(moved, 'rest', { end: at(NOW + 10) })],
])('nothing is offered when moving %s', (_, spoil) => {
  expect(offered(spoil)).toBe(0);
});
