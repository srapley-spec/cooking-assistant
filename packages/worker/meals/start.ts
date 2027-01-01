/** Starting to cook: a whole meal, or a block of what is done beforehand. */
import { prepBlocks, type CookMode } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { unwrap } from '../live/outcome.ts';
import { withoutMarked } from '../live/prep.ts';
import type { CookSeed } from '../live/record.ts';
import { plannedSeed } from '../live/seeds.ts';
import { activeCook, addActiveCook, cookObject, forgetCook } from '../store/cooks.ts';
import { plannedTimeline } from './timeline.ts';

async function startCook(env: Env, seed: CookSeed): Promise<string> {
  await addActiveCook(env, seed);
  try {
    unwrap(await cookObject(env, seed.id).start(seed));
  } catch (thrown) {
    await forgetCook(env, seed.id);
    throw thrown;
  }
  return seed.id;
}

/** The cook under way for a plan, if there is one. */
async function cookOf(env: Env, planId: string | null) {
  const active = await activeCook(env);
  return active && planId !== null && active.plan === planId ? active : null;
}

/** Starts a meal, or turns the cook its prep is running in into the cook of the whole meal. */
export async function startOrJoin(env: Env, seed: CookSeed): Promise<string> {
  const running = await cookOf(env, seed.plan);
  if (!running) return startCook(env, seed);
  unwrap(await cookObject(env, running.id).joinMeal(seed));
  return running.id;
}

/**
 * Starts a block's timers, in the plan's own cook if one is under way and in a new one if nothing
 * is. The block is found in the whole list first: leaving out what is done could change its id.
 */
export async function startPrepBlock(
  env: Env,
  planId: string,
  { blockId, mode }: { blockId: string; mode: CookMode },
): Promise<string> {
  const running = await cookOf(env, planId);
  const meal = await plannedTimeline(env, planId, running?.mode ?? mode);
  const whole = prepBlocks(meal.timeline.prep).find(({ id }) => id === blockId);
  if (!whole) throw new ApiError('not-found', 'There is no such block to do beforehand.');
  const block = withoutMarked(whole, meal.marks);
  if (block.steps.length === 0) throw new ApiError('conflict', 'All of that is already done.');

  // Prep is done against the clock of the meal it is for, however few dishes that has.
  const planned = plannedSeed(meal, mode);
  const seed = { ...planned, courses: [], steps: [], prepOnly: true, pace: 'clock' as const };
  const cook = running?.id ?? (await startCook(env, seed));
  unwrap(await cookObject(env, cook).startPrep({ block, meal: meal.timeline.steps }));
  return cook;
}
