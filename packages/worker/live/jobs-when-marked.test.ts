/** Marking a step early or late, as the Worker keeps it, leaves each job of the cook together. */
import { genericKitchen, jobsOf, type LiveStep } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { markStep } from './changes.ts';
import { newRecord } from './record.ts';
import { running } from './running.ts';
import { later, MINUTE } from './time.ts';

const NOW = '2027-01-03T12:00:00.000Z';
const at = (minutes: number) => later(NOW, minutes * MINUTE);
const readings = { thinned: () => [] };
const step = (id: string, start: number, end: number, more: Partial<LiveStep>): LiveStep => ({
  ...{ id, text: id, recipeId: 'example', kind: 'action', changed: false },
  ...{ start: at(start), end: at(end) },
  ...more,
});
/** The sauce is begun just before the rice goes on. */
const steps = [
  step('fry', 4, 6, { topic: 'Sauce' }),
  step('rinse', 0, 5, { topic: 'Rice' }),
  step('simmer', 5, 15, { topic: 'Rice', kind: 'fixed', after: ['rinse'] }),
];
const cook = newRecord(
  {
    ...{ id: 'cook', plan: null, pins: {}, mode: 'away', courses: [], steps },
    ...{ prep: [], prepOnly: false, kitchen: genericKitchen, hotHolding: null },
  },
  at(-30),
);
const together = [
  ['Rice', 'rinse', 'simmer'],
  ['Sauce', 'fry'],
];

/** The jobs, with the ids of their steps, once each step was marked done at its minute. */
function jobsAfter(marks: readonly (readonly [stepId: string, minute: number])[]) {
  const last = at(marks.at(-1)?.[1] ?? 0);
  const marked = marks.reduce(
    (from, [stepId, minute]) =>
      markStep(
        from,
        { stepId, mark: 'done', by: 'shared', actor: 'person' },
        { now: at(minute), readings },
      ),
    cook,
  );
  const { times, record } = running(marked, readings, last);
  const live = times.steps.map((one) => {
    const mark = record.marks[one.id];
    return { ...one, ...(mark && { marked: mark }) };
  });
  const jobs = jobsOf(live, { timeOf: ({ start, marked: mark }) => mark?.was?.at ?? start });
  return jobs.map((job) => [job.topic, ...job.steps.map(({ id }) => id)]);
}

test.each([
  ['the first step was done late', [['rinse', 12]]],
  ['the first step was done early', [['rinse', -10]]],
  ['the second step was done early', [['simmer', -10]]],
  [
    'the first was done late, and then the second',
    [
      ['rinse', 12],
      ['simmer', 13],
    ],
  ],
] as const)('a job stays together when %s', (_name, marks) => {
  expect(jobsAfter(marks)).toEqual(together);
});
