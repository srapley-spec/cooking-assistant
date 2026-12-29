/** Who is eating at a meal, for whatever has to suit them. */
import type { Eating, SavedPlan } from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { getHousehold } from '../store/household.ts';

/** Where nobody has said who is coming, everybody listed counts. */
export async function whoEats(
  env: Env,
  saved: readonly SavedPlan[],
): Promise<(plans: readonly string[]) => Eating[]> {
  const { household } = await getHousehold(env);
  if (!household) return () => [];
  return (plans) =>
    saved
      .filter(({ plan }) => plans.includes(plan.id))
      .map(({ coming }) => ({ household, coming }));
}
