import { expect, test } from 'vitest';
import { costOf, mayStart, meter, whyNotThisRun, worstCost } from './budget.ts';

const prices = { input: 4, output: 20 };
const budget = { monthlyCapUSD: 5, runCeilingUSD: 1.5 };

test('a call costs what its tokens cost, and at worst a token for every character', () => {
  expect(costOf({ inputTokens: 1_000_000, outputTokens: 500_000 }, prices)).toBe(14);
  expect(worstCost({ inputCharacters: 10_000, maxOutputTokens: 16_000 }, prices)).toBeCloseTo(0.36);
});

test('a run starts only if the month stays under the cap with this run at its ceiling', () => {
  expect(mayStart([], budget)).toEqual({ allowed: true, spent: 0 });
  expect(mayStart([1, 1, 1.5], budget).allowed).toBe(true);
  expect(mayStart([1, 1, 1.51], budget).allowed).toBe(false);
});

test('a run that left no record of its cost is counted at the ceiling', () => {
  expect(mayStart([null, null], budget)).toEqual({ allowed: true, spent: 3 });
  expect(mayStart([null, null, 0.6], budget).allowed).toBe(false);
});

test('the meter refuses the call that could take the run past its ceiling', () => {
  const run = meter(1, prices);
  const call = { inputCharacters: 10_000, maxOutputTokens: 16_000 };
  expect(run.may('a', call)).toBe(true);
  expect(run.spent()).toBeCloseTo(0.36);
  run.used('a', { inputTokens: 5_000, outputTokens: 4_000 });
  expect(run.spent()).toBeCloseTo(0.1);
  expect(run.may('b', call)).toBe(true);
  expect(run.may('c', call)).toBe(true);
  // 0.1 settled and 0.72 held: a third at its worst would pass 1.
  expect(run.may('d', call)).toBe(false);
  expect(run.refused).toBe(1);
});

test('a call with no numbers is refused, and usage with none keeps the worst', () => {
  const run = meter(1, prices);
  const nothing = {} as { inputCharacters: number; maxOutputTokens: number };
  expect(run.may('a', nothing)).toBe(false);
  expect(run.may('b', { inputCharacters: 10_000, maxOutputTokens: 16_000 })).toBe(true);
  run.used('b', { outputTokens: 5 } as never);
  expect(run.spent()).toBeCloseTo(0.36);
  // The count is still a number, so a call far past the ceiling is still refused.
  expect(run.may('c', { inputCharacters: 9_000_000_000, maxOutputTokens: 1 })).toBe(false);
});

test('a run started again with the same id is refused, and only a first attempt is not', () => {
  expect(whyNotThisRun('1')).toBeNull();
  expect(whyNotThisRun('2')).toContain('Re-run jobs');
  expect(whyNotThisRun(undefined)).not.toBeNull();
});

test('four attempts of one run that spent $5.35 stop the next run', () => {
  // As the month's record gives them: one run, its attempts added up.
  expect(mayStart([1.5 + 1.45 + 1.5 + 0.9], budget).allowed).toBe(false);
});

test('a call that never reports back keeps its worst cost', () => {
  const run = meter(1, prices);
  run.may('a', { inputCharacters: 10_000, maxOutputTokens: 16_000 });
  run.used('somebody-else', { inputTokens: 1, outputTokens: 1 });
  expect(run.spent()).toBeCloseTo(0.36);
});
