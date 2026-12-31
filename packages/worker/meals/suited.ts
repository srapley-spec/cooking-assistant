/** Food that is here already, held to what whoever is eating cannot have. */
import { checksFor, type FrozenCheck } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { listPlans } from '../store/plans.ts';
import { whoEats } from './eating.ts';

const UNSUITED = 'Somebody eating cannot have that. Load the list again.';
const UNCHECKED = 'Somebody has to read the packet first. Load the list again.';

interface For {
  plans: readonly string[];
  /** What a person says they have read the packet for. */
  checked: readonly string[];
}

/** Refuses while a person has not said that they read the packet for each of these. */
export function refuseUnchecked(checks: readonly FrozenCheck[], checked: readonly string[]): void {
  if (checks.some(({ term }) => !checked.includes(term))) throw new ApiError('conflict', UNCHECKED);
}

/** Refuses what somebody at these meals cannot have, or what nobody has checked for them. */
export async function refuseUnsuited(
  env: Env,
  food: Parameters<typeof checksFor>[0],
  { plans, checked }: For,
): Promise<void> {
  const eating = await whoEats(env, await listPlans(env));
  const checks = checksFor(food, eating(plans));
  if (!checks) throw new ApiError('conflict', UNSUITED);
  refuseUnchecked(checks, checked);
}
