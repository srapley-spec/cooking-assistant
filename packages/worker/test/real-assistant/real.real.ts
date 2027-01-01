/**
 * Asks the REAL assistant for a recipe for each kind of meal, and fails on anything wrong with
 * what it wrote. It costs money, so it is not one of the checks: only tools/real-assistant/run.ts
 * starts it, with a key and a meter, and only where the workflow allows (docs/stories/
 * simulated-cooks.md).
 */
import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { claudeModel } from '../../adapters/claude.ts';
import { STARTS_AT } from '../simulate/meals.ts';
import { askAndJudge, asks } from './ask-and-judge.ts';
import { metered } from './metered.ts';

const { REAL_ASSISTANT_METER: meterUrl } = env as unknown as { REAL_ASSISTANT_METER?: string };
// A model can take minutes over a recipe, and is asked again if its answer is refused.
const LIMIT_MS = 600_000;
// Taken now, before the pretend GitHub replaces it for everything else.
const outside = globalThis.fetch;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(STARTS_AT) });
});
afterEach(() => vi.useRealTimers());

test('the run has a key and a meter', () => {
  expect(env.MODEL_API_KEY, 'no key').toBeTruthy();
  expect(meterUrl, 'no meter').toBeTruthy();
});

test.each(asks)(
  'the real assistant writes a $meal that a cook can follow',
  async (ask) => {
    const wrong = await askAndJudge(ask, metered(meterUrl ?? '', claudeModel, outside));
    expect(wrong, wrong.join('\n')).toEqual([]);
  },
  LIMIT_MS,
);
