import type { LiveStep } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import limits from '../config/limits.json';
import { addTimer, changeTimer, settleChange } from './changes.ts';
import { newRecord, type LiveRecord } from './record.ts';
import { later, MINUTE } from './time.ts';

const NOW = '2027-01-03T12:00:00.000Z';
const at = (minutes: number) => later(NOW, minutes * MINUTE);
const steam: LiveStep = {
  ...{ id: 'steam', recipeId: 'example', text: 'Steam', start: at(-5), end: at(5) },
  ...{ kind: 'fixed', changed: false },
};
const boil = { ...steam, id: 'boil', start: at(5), end: at(10) };
const seed = {
  id: 'cook',
  plan: null,
  pins: {},
  mode: 'away',
  courses: [],
  steps: [steam, boil],
} as const;
const record = newRecord({ ...seed, courses: [], steps: [...seed.steps] }, at(-5));
const change = (from: LiveRecord, timerId: string, minutes: number) =>
  changeTimer(from, { timerId, minutes, actor: 'assistant' }, NOW);

test('undoing the assistant’s second change goes back to before its first', () => {
  const twice = change(change(record, 'steam', 20), 'steam', 30);
  expect(twice.changes).toHaveLength(1);
  const undone = settleChange(twice, twice.changes[0]?.id ?? '', 'undo');
  expect(undone.steps.find(({ id }) => id === 'steam')).toEqual(steam);
  expect(undone.changes).toEqual([]);
});

test('a timer that has not started cannot be given a new time', () => {
  expect(() => change(record, 'boil', 20)).toThrow('has not started');
});

test('there is a limit to the timers one cook can be given', () => {
  const timer = { text: 'Stir', minutes: 5, actor: 'assistant' } as const;
  let full = record;
  for (let n = 0; n < limits.maxAddedTimers; n += 1) full = addTimer(full, timer, NOW).record;
  expect(() => addTimer(full, timer, NOW)).toThrow('too many timers');
});
