/**
 * The way the real assistant is asked and judged, proved with a stand-in that answers with an
 * invented recipe. Nothing here asks a real model or spends anything.
 */
import type { Recipe } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { scriptedModel } from '../model.ts';
import { recipes, STARTS_AT } from '../simulate/meals.ts';
import { askAndJudge, asks } from './ask-and-judge.ts';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(STARTS_AT) });
});
afterEach(() => vi.useRealTimers());

const loaf = recipes.find(({ id }) => id === 'sim-apple-loaf') ?? ({} as Recipe);
const answer = (recipe: object) => ({ recipe, parts: [], flags: [], foodsUsed: [] });
const bake = asks.find(({ meal }) => meal === 'bake') ?? { meal: 'bake', text: '' };
const LIMIT_MS = 60_000;

test('every ask names a simulated meal', async () => {
  const { meals } = await import('../simulate/meals.ts');
  for (const { meal } of asks) expect(meals.map(({ id }) => id)).toContain(meal);
});

test(
  'a recipe written as it should be has nothing wrong beyond what is known',
  async () => {
    expect(await askAndJudge(bake, scriptedModel(answer(loaf)))).toEqual([]);
  },
  LIMIT_MS,
);

test(
  'a recipe that leaves the cook to guess is reported',
  async () => {
    const steps = loaf.steps.map((step) => ({ ...step, endText: '' }));
    const vague = answer({ ...loaf, steps });
    const wrong = await askAndJudge(bake, scriptedModel(vague, vague));
    expect(wrong.join('\n')).toContain('timer-says-end');
  },
  LIMIT_MS,
);
