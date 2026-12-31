import { expect, test } from 'vitest';
import { plan } from '../../../../tests/fixtures/index.ts';
import { aheadChoice, planAhead } from './ahead-choice.ts';

const both = { canGetAhead: ['day-before', 'morning'] as ('day-before' | 'morning')[] };
const idsOn = (today: string, ahead?: 'day-before') =>
  aheadChoice({ date: '2031-01-05', ...(ahead && { ahead }) }, both, today)?.options.map(
    ({ id }) => id,
  );

test('the day before is offered until it has gone, unless it is what was chosen', () => {
  expect(idsOn('2031-01-04')).toEqual(['day-before', 'morning', 'with-the-cooking']);
  expect(idsOn('2031-01-05')).toEqual(['morning', 'with-the-cooking']);
  expect(idsOn('2031-01-05', 'day-before')).toContain('day-before');
  expect(idsOn('2031-01-06')).toBeUndefined();
});

test('nothing is offered where nothing can be done ahead', () => {
  expect(aheadChoice(plan, {}, '2031-01-01')).toBeNull();
});

test('choosing says so in the plan, and going back leaves it as it was', () => {
  const early = planAhead(plan, 'morning');
  expect(early.ahead).toBe('morning');
  expect(planAhead(early, 'with-the-cooking')).toEqual(plan);
});
