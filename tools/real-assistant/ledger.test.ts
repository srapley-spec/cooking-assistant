import { expect, test } from 'vitest';
import { costIn, earlierCosts, monthStart } from './ledger.ts';

const PREFIX = 'real-assistant-cost-';

test('the cost of a run is read from the name of its artifact', () => {
  expect(costIn([`${PREFIX}0.4312`, 'something-else'], PREFIX)).toBe(0.4312);
  expect(costIn([`${PREFIX}0`], PREFIX)).toBe(0);
});

test('a run with no readable cost has none, so that it is counted at the ceiling', () => {
  expect(costIn([], PREFIX)).toBeNull();
  expect(costIn([PREFIX], PREFIX)).toBeNull();
  expect(costIn([`${PREFIX}lots`, `${PREFIX}-1`], PREFIX)).toBeNull();
});

test('the month begins on its first day in UTC', () => {
  expect(monthStart(new Date('2031-03-17T10:00:00Z'))).toBe('2031-03-01T00:00:00Z');
});

test('every other run that began is counted, and this run and skipped runs are not', async () => {
  const runs = [
    { id: 1, conclusion: 'success' },
    { id: 2, conclusion: 'failure' },
    { id: 3, conclusion: 'skipped' },
    { id: 4, conclusion: null },
    { id: 5, conclusion: 'cancelled' },
  ];
  const names: Record<number, string[]> = { 1: [`${PREFIX}0.5`], 2: [], 5: [`${PREFIX}0.25`] };
  const costs = await earlierCosts(runs, 4, (run) => Promise.resolve(names[run] ?? []), PREFIX);
  expect(costs).toEqual([0.5, null, 0.25]);
});
