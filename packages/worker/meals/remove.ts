import { leftBy, type Plan } from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { removePlan } from '../store/plans.ts';
import { saidOfShopping } from '../store/shopping.ts';
import { leaveSpare } from '../store/spare-food.ts';
import { requirePlan } from './plans.ts';
import { listsFor } from './shopping.ts';

const isAhead = ({ courses }: Plan): boolean =>
  courses.some(({ serveAt }) => Date.parse(serveAt) > Date.now());

/** What stays in the house without this meal. One already eaten leaves nothing. */
async function foodLeft(env: Env, plan: Plan): Promise<D1PreparedStatement[]> {
  const said = (await saidOfShopping(env, [plan.id])).get(plan.id);
  // Without anything in the house the recipes are not needed, and may not be there to read.
  if (!isAhead(plan) || !said || said.have.size + said.held.size === 0) return [];
  const [list] = await listsFor(env, [plan]);
  return leftBy(list?.lines ?? []).map(({ line: { id, item, unit }, quantity }) =>
    leaveSpare(env, plan.id, { id, item, ...(unit === undefined ? {} : { unit }), quantity }),
  );
}

/** Removes a meal, and keeps in view the food that is in the house for it. */
export async function removeMeal(env: Env, id: string): Promise<void> {
  const { plan } = await requirePlan(env, id);
  await removePlan(env, id, await foodLeft(env, plan));
}
