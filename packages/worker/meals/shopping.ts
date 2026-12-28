import { shoppingList, type PlanShopping } from '@cooking-assistant/core';
import { refuseProblems } from '../api/api-error.ts';
import { library } from '../data/library.ts';
import type { Env } from '../env.ts';
import { linesInHouse } from '../store/shopping.ts';
import { requirePlan } from './plans.ts';

/** One merged list for the plan as it is now, with what someone has already said they have. */
export async function shoppingFor(env: Env, planId: string): Promise<PlanShopping> {
  const { plan } = await requirePlan(env, planId);
  const { recipes, foodSafety } = await library(env);
  const list = shoppingList(plan, recipes, { foodSafety });
  if (!list.ok) {
    refuseProblems('This plan no longer works with its recipes.', list.errors);
    return { items: [] };
  }
  const have = await linesInHouse(env, planId);
  return { items: list.lines.map((line) => ({ ...line, have: have.has(line.id) })) };
}
