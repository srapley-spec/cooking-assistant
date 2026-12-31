/** Who is eating at a meal, for whatever has to suit them. */
import { whoCounts, type Eating, type SavedPlan } from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { getHousehold } from '../store/household.ts';

export async function whoEats(
  env: Env,
  saved: readonly SavedPlan[],
): Promise<(plans: readonly string[]) => Eating[]> {
  const { household } = await getHousehold(env);
  if (!household) return () => [];
  return (plans) =>
    saved
      .filter(({ plan }) => plans.includes(plan.id))
      .map(({ coming }) => ({ household, coming: whoCounts(household, coming) }));
}
