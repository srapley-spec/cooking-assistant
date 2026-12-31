/** What the public record says about the probes of a cook. */
import type { LiveStep, Plan } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import type { CookHistory } from '../live/record.ts';
import { cookRecord } from './record.ts';

const at = (minute: number) => `2031-01-05T12:${String(minute).padStart(2, '0')}:00.000Z`;
const step = (id: string, over: Partial<LiveStep>): LiveStep => ({
  ...{ id, recipeId: 'example', text: id, kind: 'probe', changed: false },
  ...{ start: at(0), end: at(30) },
  ...over,
});
const history: CookHistory = {
  ...{ id: 'example', plan: null, pins: {}, mode: 'home', startedAt: at(0), finishedAt: at(59) },
  ...{ courses: [], prep: [], shiftMinutes: 0, marks: {}, planned: {}, announcements: [] },
  steps: [
    step('bird', { probes: [{ number: 1, label: 'Breast', target: 70 }] }),
    step('fish', {
      probes: [
        { number: 1, label: 'Somebody’s fish', target: 60, since: at(20), countsFrom: at(21) },
      ],
      places: [{ label: 'Somebody’s fish', target: 60, added: true }],
    }),
  ],
  probes: [
    { number: 1, label: 'Breast', target: 70, readings: [{ at: at(19), value: 71 }] },
    { number: 1, label: 'Somebody’s fish', target: 60, readings: [{ at: at(25), value: 30 }] },
  ],
};
const plan = {
  ...{ v: 1, id: 'example', date: '2031-01-05', headCount: 2, courses: [] },
} as unknown as Plan;
const publish = { notes: false, feedback: false, photos: [] };
const record = cookRecord({ history, plan, feedback: [], photos: [] }, publish);

test('a probe used in two things leaves the readings of each', () => {
  expect(record.probes?.map(({ step, readings }) => [step, readings.map((r) => r.value)])).toEqual([
    ['bird', [71]],
    ['fish', [30]],
  ]);
});

test('words somebody typed for a part of the food are not made public', () => {
  expect(record.probes?.map(({ place }) => place)).toEqual(['Breast', 'Another part, probe 1']);
  expect(JSON.stringify(record)).not.toContain('Somebody');
});
