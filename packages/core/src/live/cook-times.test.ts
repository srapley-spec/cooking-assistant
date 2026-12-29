import { describe, expect, test } from 'vitest';
import cases from '../../../../tests/contracts/core/live-cook-times.json' with { type: 'json' };
import example from '../../../worker/data/example-cook.json' with { type: 'json' };
import genericKitchen from '../generic-kitchen.ts';
import type { StepKind } from '../types.ts';
import { cookTimes, isBeingHeld, neededBy, type RunningCook } from './cook-times.ts';
import type { ProbeReadings } from './probe-step.ts';
import type { LiveStep, Marks } from './types.ts';

const BEGIN = Date.UTC(2027, 0, 3, 12);
const inMinutes = (minutes: number) => new Date(BEGIN + minutes * 60_000).toISOString();
/** "18:30" is eighteen and a half minutes in. */
function at(clock: string): string {
  const [minutes = 0, seconds = 0] = clock.split(':').map(Number);
  return inMinutes(minutes + seconds / 60);
}
const short = (id: string) => id.split('/').at(-1) ?? id;

const steps: LiveStep[] = example.steps.map(({ kind, start, end, dueBy, ...step }) => ({
  ...step,
  kind: kind as StepKind,
  start: inMinutes(start),
  end: inMinutes(end),
  ...(dueBy !== undefined && { dueBy: inMinutes(dueBy) }),
}));
const planned = Object.fromEntries(steps.map(({ id, start, end }) => [id, { start, end }]));
const cook = (over: Partial<RunningCook> = {}): RunningCook => ({
  ...{ steps, marks: {}, planned, kitchen: genericKitchen },
  ...over,
});
const marked = (marks: Record<string, string[]>): Marks =>
  Object.fromEntries(
    steps.flatMap(({ id }) => {
      const [mark, time = ''] = marks[short(id)] ?? [];
      return mark ? [[id, { mark: mark as 'done' | 'skipped', at: at(time), by: 'shared' }]] : [];
    }),
  );
const reading =
  (values: readonly (readonly [string, number])[], probe = 1): ProbeReadings =>
  (number, since) =>
    number === probe
      ? values.map(([time, value]) => ({ at: at(time), value })).filter((one) => one.at >= since)
      : [];

interface Case {
  name: string;
  now: string;
  moved: Record<string, [string, string]>;
  estimated: string[];
  behindMinutes?: number;
  problems?: string[];
  readings?: [string, number][];
  marks?: Record<string, string[]>;
  reached?: Record<string, string>;
  timeSet?: Record<string, [string, string]>;
}

/** The example cook with what a case says has happened to it. */
function happened({ marks = {}, reached = {}, timeSet = {} }: Case): RunningCook {
  return cook({
    marks: marked(marks),
    steps: steps.map((step) => {
      const target = reached[short(step.id)];
      const set = timeSet[short(step.id)];
      return {
        ...step,
        ...(target && { reachedAt: at(target) }),
        ...(set && { start: at(set[0]), end: at(set[1]), timeSet: true as const }),
      };
    }),
  });
}

test.each(cases.cases as unknown as Case[])('$name', (one) => {
  const found = cookTimes(happened(one), reading(one.readings ?? []), at(one.now));
  const times = Object.fromEntries(
    found.steps.map(({ id, start, end }) => [short(id), [start, end]]),
  );
  const expected = Object.entries({ ...cases.planned, ...one.moved });
  expect(times).toEqual(Object.fromEntries(expected.map(([id, slot]) => [id, slot.map(at)])));
  expect([...found.estimated].map(short).sort()).toEqual(one.estimated);
  expect(found.behindMinutes).toBe(one.behindMinutes ?? 0);
  expect(found.problems.map(({ kind }) => kind)).toEqual(one.problems ?? []);
});

const ROAST = 'example-roast/roast';
const roastEnd = (found: { steps: LiveStep[] }) => found.steps.find(({ id }) => id === ROAST)?.end;

describe('a step with two probes', () => {
  const both = (allProbes: boolean) =>
    cook({
      steps: steps.map((step) =>
        step.id === ROAST
          ? {
              ...step,
              allProbes,
              probes: [1, 2].map((number) => ({ number, label: `${number}`, target: 60 })),
            }
          : step,
      ),
    });
  const fast = [
    ['02:00', 20],
    ['10:00', 44],
  ] as const;
  const slow = [
    ['02:00', 20],
    ['10:00', 36],
  ] as const;
  const two: ProbeReadings = (number, since) =>
    number === 1 ? reading(fast)(1, since) : reading(slow, 2)(2, since);

  test('ends with the first, or with the last if it needs both', () => {
    expect(roastEnd(cookTimes(both(false), two, at('10:00')))).toBe(at('15:20'));
    expect(roastEnd(cookTimes(both(true), two, at('10:00')))).toBe(at('22:00'));
  });

  test('ends once its food has stayed hot enough for long enough', () => {
    const hold = { minimum: 60, minutes: 2 };
    const held = steps.map((step) =>
      step.id === ROAST
        ? { ...step, probes: [{ number: 1, label: 'Middle', target: 60, hold }] }
        : step,
    );
    expect(roastEnd(cookTimes(cook({ steps: held }), reading(fast), at('10:00')))).toBe(
      at('17:20'),
    );
  });

  test('needing both, says nothing until both can be forecast', () => {
    const found = cookTimes(both(true), reading(fast), at('10:00'));
    expect(roastEnd(found)).toBe(at('18:00'));
  });
});

test('a problem the plan already had is not reported again', () => {
  const clash = steps.map((step) =>
    step.id.endsWith('/steam')
      ? { ...step, equipment: 'main-oven', setting: { mode: 'grill' } }
      : step,
  );
  const kinds = (now: RunningCook) =>
    cookTimes(now, () => [], at('01:00')).problems.map(({ kind }) => kind);
  expect(kinds(cook({ steps: clash }))).toEqual([]);
  const apart = {
    ...planned,
    'example-vegetables/steam': { start: at('40:00'), end: at('50:00') },
  };
  expect(kinds(cook({ steps: clash, planned: apart }))).toContain('equipment-setting');
});

test('a step is needed when the first step that waits for it starts, or when it is due', () => {
  const when = (id: string) => {
    const step = steps.find((one) => one.id.endsWith(id));
    return step && neededBy(step, steps);
  };
  expect(when('/rest')).toBe(at('28:00'));
  expect(when('/serve')).toBe(at('30:00'));
});

test('food is being held from when its rest begins until someone says it is over', () => {
  const held = (now: string, marks: Marks = {}) => isBeingHeld(ROAST, { steps, marks }, at(now));
  expect(held('17:00')).toBe(false);
  expect(held('18:00')).toBe(true);
  expect(held('60:00')).toBe(true);
  expect(held('20:00', marked({ rest: ['done', '19:00'] }))).toBe(false);
  expect(isBeingHeld('example-vegetables/chop', { steps, marks: {} }, at('20:00'))).toBe(false);
});
