/** The cook lists its steps as jobs, each under its heading. */
import type { CookState, CookStep } from '@cooking-assistant/core';
import { describe, expect, test } from 'vitest';
import running from '../../../../tests/contracts/i2/states/running.json' with { type: 'json' };
import { asOfNow } from './as-of-now.ts';
import { toCookView } from './cook-view.ts';

const START = Date.parse(running.now);
const at = (minute: number) => new Date(START + minute * 60_000).toISOString();
const step = (id: string, over: Partial<CookStep>): CookStep => ({
  ...{ id, text: id, recipeId: null, kind: 'action', estimated: false, changed: false },
  ...{ start: at(0), end: at(5), status: 'not-started' },
  ...over,
});
const done = (minute: number) =>
  ({ status: 'done', marked: { mark: 'done', at: at(minute), by: 'shared' } }) as const;

function look(steps: CookStep[], finishedInPlace = false) {
  const cook = { ...running, steps } as CookState;
  const live = asOfNow({ link: 'live', heardAt: 0, cook }, 0, []);
  if (!live.cook) throw new Error('no cook');
  const wishes = { selected: null, showEarlier: false, finishedInPlace };
  return toCookView(live, { cook: live.cook, waiting: 0, curves: [], wishes });
}

describe('steps in jobs', () => {
  test('a job is listed to its end, under its dish, on both lists', () => {
    const { timers, meal } = look(running.steps as CookStep[]);
    const rows = [
      ['example-vegetables/chop', 'Example vegetables'],
      ['example-vegetables/put-on', undefined],
      ['example-vegetables/steam', undefined],
      ['timer-1', 'Added during the cook'],
      ['example-roast/roast', 'Example roast'],
      ['example-roast/rest', undefined],
      ['example-roast/serve', undefined],
    ];
    expect(timers.map(({ row: { id, heading } }) => [id, heading])).toEqual(rows);
    expect(meal.rows.slice(1).map(({ id, heading }) => [id, heading])).toEqual(rows);
  });

  test('a finished step keeps its job together, and its heading', () => {
    const rice = { recipeId: 'a', topic: 'Rice' };
    const rinse = step('rinse', { ...rice, start: at(-5), end: at(0) });
    const cover = step('cover', {
      ...{ ...rice, kind: 'fixed', status: 'not-started', after: ['rinse'] },
      ...{ start: at(0), end: at(10) },
    });
    const fry = step('fry', { ...{ recipeId: 'a', topic: 'Curry' }, start: at(0), end: at(2) });
    const steps = [{ ...fry, status: 'due' as const }, cover, { ...rinse, ...done(0) }];
    const view = look(steps, true);
    const headed = [
      ['rinse', 'Rice'],
      ['cover', undefined],
      ['fry', 'Curry'],
    ];
    expect(view.meal.rows.map(({ id, heading }) => [id, heading])).toEqual(headed);
    const both = view.listed.map((one) => ('row' in one ? one.row : one.finishedRow));
    expect(both.map(({ id, heading }) => [id, heading])).toEqual(headed);
  });

  test('the last job left still has its heading once the others are finished', () => {
    const rice = step('rice', { topic: 'Rice', start: at(0), end: at(10), status: 'due' });
    const { timers } = look([step('fry', { topic: 'Curry', ...done(-5) }), rice]);
    expect(timers.map(({ row: { id, heading } }) => [id, heading])).toEqual([['rice', 'Rice']]);
  });
});
