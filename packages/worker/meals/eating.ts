/** Who is eating at a meal, for whatever has to suit them. */
import {
  usualTable,
  type Coming,
  type Eating,
  type Household,
  type SavedPlan,
} from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { getHousehold } from '../store/household.ts';

/** Whoever was picked. With nobody picked, whoever usually eats here, and no visitor. */
export const whoCounts = (household: Household, picked: Coming | null | undefined): Coming =>
  picked ?? usualTable(household);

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
