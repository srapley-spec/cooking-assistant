import type { LiveStep } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import limits from '../config/limits.json';
import { addTimer, changeTimer, markStep, settleChange, shiftCook } from './changes.ts';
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
  const undone = settleChange(twice, twice.changes[0]?.id ?? '', 'undo', NOW);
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

const roast: LiveStep = {
  ...{ id: 'roast', recipeId: 'example', text: 'Roast', start: at(-60), end: at(-10) },
  ...{ kind: 'probe', changed: false, probes: [{ number: 1, label: 'Roast', target: 60 }] },
};
const rest = { ...steam, id: 'rest', start: at(-10), end: at(10), after: ['roast'] };
const carve = { ...steam, id: 'carve', start: at(10), end: at(15), after: ['rest'] };
const waiting = { ...record, startedAt: at(-60), steps: [roast, rest, carve] };
const mark = (
  from: LiveRecord,
  request: { stepId?: string; mark: 'done' | 'skipped' | 'undo'; actor?: 'person' },
  now = NOW,
) => markStep(from, { stepId: 'roast', by: 'sam', actor: 'assistant', ...request }, now);
const undo = (from: LiveRecord, now = NOW) =>
  settleChange(from, from.changes[0]?.id ?? '', 'undo', now);
const starts = ({ steps }: LiveRecord) => steps.map(({ start }) => start);

test('undoing a mark on a probe step puts back the times of what waited for it', () => {
  const marked = mark(waiting, { mark: 'done' });
  expect(starts(marked)).toEqual([at(-60), NOW, at(20)]);
  expect(undo(marked)).toEqual(waiting);
});

test('it puts them back after two marks at different times', () => {
  const again = mark(mark(waiting, { mark: 'done' }), { mark: 'skipped' }, at(5));
  expect(starts(again)).toEqual([at(-60), at(5), at(25)]);
  expect(undo(again, at(5))).toEqual(waiting);
});

test('it keeps what a person has done since: a later schedule, and a step marked done', () => {
  const marked = mark(waiting, { mark: 'done' });
  const later = shiftCook(marked, { minutes: 10, actor: 'person' }, NOW);
  expect(starts(undo(later))).toEqual([at(-60), at(-10), at(20)]);
  const rested = mark(marked, { stepId: 'rest', mark: 'done', actor: 'person' });
  expect(starts(undo(rested))).toEqual([at(-60), NOW, at(10)]);
});

const courses = [{ name: 'Main', serveAt: at(40) }];
const soon = { ...steam, id: 'soon', start: at(4), end: at(9) };
const meal = { ...record, courses, steps: [steam, soon, { ...carve, after: ['soon'] }] };
const move = (from: LiveRecord, minutes: number) =>
  shiftCook(from, { minutes, actor: 'assistant' }, NOW);

test.each([-45, -10, -3, 10])('undoing a move of %i minutes puts everything back', (minutes) => {
  const moved = move(meal, minutes);
  expect(starts(moved)).not.toEqual(starts(meal));
  expect(undo(moved)).toEqual(meal);
  expect(undo(moved, at(1))).toEqual(meal);
});

test('undoing a move leaves a step that has begun since at the time it began', () => {
  const undone = undo(move(meal, 10), at(15));
  expect(starts(undone)).toEqual([at(-5), at(14), at(10)]);
  expect(undone).toMatchObject({ courses, shiftMinutes: 0 });
});

test('moving by nothing leaves nothing to confirm', () => {
  expect(move(meal, 0)).toEqual(meal);
});

test('undoing a timer that was also marked removes its mark', () => {
  const timer = { text: 'Stir', minutes: 5, actor: 'assistant' } as const;
  const added = addTimer(record, timer, NOW);
  const marked = mark(added.record, { stepId: added.timer.id, mark: 'done' });
  expect(marked.marks).toHaveProperty(added.timer.id);
  expect(undo(marked)).toEqual(record);
});
