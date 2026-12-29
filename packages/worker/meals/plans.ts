/** Making and changing plans. Every way of saving one goes through here, so none skips a check. */
import {
  comingProblems,
  countComing,
  countMissing,
  planIngredients,
  validateComing,
  type Coming,
  type CountedSavedPlan,
  type Plan,
  type SavedPlan,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import { refuseProblems } from '../api/refuse.ts';
import { library, type Library } from '../data/library.ts';
import type { Env } from '../env.ts';
import { getHousehold } from '../store/household.ts';
import { getPlan, insertPlan, replacePlan } from '../store/plans.ts';

const DRAFT_ID = 'new-plan';
const WITHOUT_A_MENU = 'meal';

export async function requirePlan(env: Env, id: string): Promise<SavedPlan> {
  const saved = await getPlan(env, id);
  if (!saved) throw new ApiError('not-found', 'There is no such plan.');
  return saved;
}

/** Works the whole meal through, so a plan that could not be cooked is never saved. */
function checkedPlan(json: unknown, { recipes, menus, foodSafety }: Library): Plan {
  const plan = json as Plan;
  const worked = planIngredients(plan, recipes, { foodSafety });
  refuseProblems('The plan is not right yet.', worked.ok ? [] : worked.errors);
  if (plan.menu !== undefined && !Object.hasOwn(menus, plan.menu)) {
    const message = `there is no menu "${plan.menu}"`;
    refuseProblems('The plan is not right yet.', [{ path: 'menu', message }]);
  }
  return plan;
}

/** An id that says which meal, for whoever reads the store, and that nobody could guess. */
export const newMealId = ({ menu = WITHOUT_A_MENU, date }: Plan): string =>
  [menu, date, crypto.randomUUID()].join('-');

/** Saves a new plan and gives it its id. */
export async function createPlan(env: Env, draft: object): Promise<SavedPlan> {
  const plan = checkedPlan({ ...draft, id: DRAFT_ID }, await library(env));
  return insertPlan(env, { ...plan, id: newMealId(plan) });
}

/** Replaces a plan, and counts any choice it leaves open from who is coming. */
export async function savePlan(env: Env, json: unknown, revision: number): Promise<SavedPlan> {
  const data = await library(env);
  const plan = checkedPlan(json, data);
  const { coming } = await requirePlan(env, plan.id);
  const { household } = await getHousehold(env);
  const people = coming && household && { recipes: data.recipes, household, coming };
  const counted = people ? countMissing(plan, people).plan : plan;
  return replacePlan(env, { revision, plan: counted, coming });
}

/** Who is coming, once everyone named is somebody listed. */
export async function checkedComing(env: Env, json: unknown) {
  const message = 'Who is coming is not right yet.';
  refuseProblems(message, validateComing(json).errors);
  const coming = json as Coming;
  const { household } = await getHousehold(env);
  if (!household) throw new ApiError('conflict', 'Add the people first.');
  refuseProblems(message, comingProblems(coming, household));
  return { coming, household };
}

/** Says who is coming, which sets the head count and how many have each option. */
export async function setComing(
  env: Env,
  id: string,
  { revision, coming: json }: { revision: number; coming: unknown },
): Promise<CountedSavedPlan> {
  const { plan: before } = await requirePlan(env, id);
  const { coming, household } = await checkedComing(env, json);
  const data = await library(env);
  const people = { recipes: data.recipes, household, coming };
  const { plan, undecided } = countComing(before, people);
  const saved = await replacePlan(env, { revision, plan: checkedPlan(plan, data), coming });
  return { ...saved, undecided };
}
