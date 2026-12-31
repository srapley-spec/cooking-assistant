import {
  buyingProgress,
  isInHouse,
  keptFor,
  shoppingAcross,
  shoppingList,
  type Claim,
  type MealLine,
  type MealsShopping,
  type Plan,
  type PlanShopping,
  type Problem,
} from '@cooking-assistant/core';
import { refuseProblems } from '../api/refuse.ts';
import { library } from '../data/library.ts';
import type { Env } from '../env.ts';
import { cooksOfPlans } from '../store/cooks.ts';
import { plansBetween, type DayRange } from '../store/plans.ts';
import { saidOfShopping } from '../store/shopping.ts';
import { listKept } from '../store/freezer-kept.ts';
import { listSpare } from '../store/spare-food.ts';
import { findsInCupboard } from './cupboard.ts';
import { whoEats } from './eating.ts';
import { offersFromFreezer } from './frozen.ts';
import { requirePlan } from './plans.ts';

/** One plan's own list. With problems it has no lines. */
interface WorkedList {
  plan: string;
  problems: Problem[];
  lines: MealLine[];
}

/** What each plan needs as it is now, with what has been said about it. */
export async function listsFor(env: Env, plans: readonly Plan[]): Promise<WorkedList[]> {
  const ids = plans.map(({ id }) => id);
  const [{ recipes, foodSafety }, said, kept] = await Promise.all([
    library(env),
    saidOfShopping(env, ids),
    listKept(env),
  ]);
  return plans.map((plan) => {
    const list = shoppingList(plan, recipes, { foodSafety });
    if (!list.ok) return { plan: plan.id, problems: list.errors, lines: [] };
    const about = said.get(plan.id);
    const own = kept.filter((one) => one.plan === plan.id);
    const lines = list.lines.map((line) => ({
      ...line,
      have: about?.have.has(line.id) ?? false,
      sent: about?.sent.get(line.id) ?? null,
      held: about?.held.get(line.id) ?? null,
      notInCupboard: about?.notInCupboard.has(line.id) ?? false,
      frozen: keptFor(
        line,
        own.filter((one) => one.line === line.id),
      ),
    }));
    return { plan: plan.id, problems: [], lines };
  });
}

/** What each of these meals wants of one line, in the order named. */
export async function claimsOn(
  env: Env,
  planIds: readonly string[],
  lineId: string,
): Promise<Claim[]> {
  const saved = await Promise.all(planIds.map((id) => requirePlan(env, id)));
  const lists = await listsFor(
    env,
    saved.map(({ plan }) => plan),
  );
  return lists.flatMap(({ plan, lines }) =>
    lines.filter(({ id }) => id === lineId).map((line) => ({ plan, line })),
  );
}

/** One merged list for the plan as it is now, with what someone has already said they have. */
export async function shoppingFor(env: Env, planId: string): Promise<PlanShopping> {
  const { plan } = await requirePlan(env, planId);
  const [list] = await listsFor(env, [plan]);
  refuseProblems('This plan no longer works with its recipes.', list?.problems ?? []);
  return { lines: (list?.lines ?? []).map((line) => ({ ...line, have: isInHouse(line) })) };
}

/** One list for one meal, or for every meal on some days. */
export type WhichMeals = { plan: string } | DayRange;

/** A meal already cooked has nothing left to buy, though its day may not be over. */
async function plansToShopFor(env: Env, days: DayRange) {
  const [saved, cooks] = await Promise.all([plansBetween(env, days), cooksOfPlans(env)]);
  return saved.filter(({ plan }) => cooks.get(plan.id)?.status !== 'finished');
}

/** One list for them all. A meal that no longer works says so, and the others are still listed. */
export async function shoppingForMeals(env: Env, which: WhichMeals): Promise<MealsShopping> {
  const saved =
    'plan' in which ? [await requirePlan(env, which.plan)] : await plansToShopFor(env, which);
  const plans = saved.map(({ plan }) => plan);
  const [lists, spare, frozenOffer, eating] = await Promise.all([
    listsFor(env, plans),
    listSpare(env),
    offersFromFreezer(env, saved),
    whoEats(env, saved),
  ]);
  // After the lists, which bring the copy of the data repository up to date.
  const inCupboard = await findsInCupboard(env, eating);
  return {
    meals: lists.map(({ plan, problems, lines }) => ({ plan, problems, ...buyingProgress(lines) })),
    lines: shoppingAcross(lists, { spare, eating, frozenFor: frozenOffer, inCupboard }),
    spare,
  };
}
