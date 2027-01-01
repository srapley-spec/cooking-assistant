/**
 * Cooks five kinds of meal the app should handle through the real Worker, with a pretend clock, a
 * pretend cook and a pretend house, and holds what happened against tests/simulate/expectations.json.
 * What is known to fail is listed in tests/simulate/known-failures.json, with why: a new failure
 * fails here, and so does a mend that leaves its line in that list. A line marked `until` holds
 * only while the Worker under test does not cook one dish at the cook's own pace.
 */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import known from '../../../../tests/simulate/known-failures.json';
import { checks, judge } from './checks.ts';
import { expectations } from './expectations.ts';
import { meals, STARTS_AT } from './meals.ts';
import { cookThrough } from './pretend-cook.ts';
import { isOwnPace } from './transcript.ts';

const LIMIT_MS = 60_000;
interface Known {
  meal: string;
  expectation: string;
  /** Set when a way of cooking mends it: the line holds only for cooks that do not go that way. */
  until?: string;
}
const failures: Known[] = known.failures;
/** What a meal is known to fail, for a cook that went at its own pace or by the clock. */
const knownFor = (meal: string, atOwnPace: boolean) =>
  failures
    .filter((failure) => failure.meal === meal && !(atOwnPace && failure.until === 'own-pace'))
    .map(({ expectation }) => expectation);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(STARTS_AT) });
});
afterEach(() => vi.useRealTimers());

test('every expectation has a check, and every check an expectation', () => {
  expect(Object.keys(checks).sort()).toEqual(expectations.map(({ id }) => id).sort());
});

test.each(meals)(
  'a simulated $kind fails only what is known to fail',
  async (meal) => {
    const transcript = await cookThrough(meal);
    const results = judge(transcript);
    const expected = knownFor(meal.id, isOwnPace(transcript.first));
    const failed = results.filter(({ wrong }) => wrong.length > 0);
    const report = failed.map(({ id, says, wrong }) => `${id}: ${says}\n  ${wrong.join('\n  ')}`);
    expect(failed.map(({ id }) => id).sort(), report.join('\n')).toEqual(expected.sort());
  },
  LIMIT_MS,
);
