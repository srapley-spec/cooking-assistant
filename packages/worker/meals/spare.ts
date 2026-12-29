import { shareSpare } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { getSpare, takeSpare } from '../store/spare-food.ts';
import { claimsOn } from './shopping.ts';

/** Gives spare food to the meals named that still have some of it to buy, in the order named. */
export async function useSpare(env: Env, planIds: readonly string[], lineId: string) {
  const food = await getSpare(env, lineId);
  if (!food) throw new ApiError('conflict', 'That is not spare any more. Load the list again.');
  const shares = shareSpare(food, await claimsOn(env, planIds, lineId));
  if (shares.length > 0) await takeSpare(env, food, shares);
}
