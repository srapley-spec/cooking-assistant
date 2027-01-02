/**
 * Keeps tests/simulate/shown/: what the Worker told every screen at a few moments of each
 * simulated cook of one dish. The browser tests show those to the real Cook screen
 * (tests/browser/simulated-cooks.spec.ts). If a cook now goes differently this fails, and
 * `npm run simulate:shown` writes the files again.
 */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { meals, STARTS_AT } from './meals.ts';
import { cookThrough } from './pretend-cook.ts';
import { shownMoments } from './shown.ts';

const LIMIT_MS = 60_000;
const HOW_TO_MEND =
  'If the cook was meant to change, run `npm run simulate:shown` and commit the files';
const oneDish = meals.filter(({ dishes }) => dishes.length === 1);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(STARTS_AT) });
});
afterEach(() => vi.useRealTimers());

test.each(oneDish)(
  'what a screen is told during $id is what the browser tests show',
  async (meal) => {
    const shown = { meal, moments: shownMoments(await cookThrough(meal)) };
    const file = `../../../../tests/simulate/shown/${meal.id}.json`;
    await expect(`${JSON.stringify(shown, null, 2)}\n`).toMatchFileSnapshot(file, HOW_TO_MEND);
  },
  LIMIT_MS,
);
