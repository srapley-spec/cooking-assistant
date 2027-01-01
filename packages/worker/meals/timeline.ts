import {
  writtenOrder,
  brokenNeeds,
  buildTimeline,
  defrostRows,
  findClashes,
  genericKitchen,
  whoCounts,
  type CookMode,
  type FoodKind,
  type HoldRule,
  type Kitchen,
  type Marks,
  type Plan,
  type PlanTimeline,
  type SavedPlan,
  type Timeline,
} from '@cooking-assistant/core';
import { refuseProblems } from '../api/refuse.ts';
import { library, type Library } from '../data/library.ts';
import type { Env } from '../env.ts';
import { keptBy } from '../store/freezer-kept.ts';
import { listFrozen } from '../store/freezer.ts';
import { getHousehold } from '../store/household.ts';
import { getKitchen } from '../store/kitchen.ts';
import { marksOnPlan } from '../store/plan-marks.ts';
import { foodKindsIn } from './food-kinds.ts';
import { requirePlan } from './plans.ts';
import { cookUnderWay, startedBlocks } from './under-way.ts';

type UsedKitchen = Pick<PlanTimeline, 'kitchen'> & { list: Kitchen };

/** The home list for a meal at home, once there is one. Anywhere else, an ordinary kitchen. */
async function kitchenFor(env: Env, place: CookMode): Promise<UsedKitchen> {
  const list = place === 'home' ? (await getKitchen(env)).kitchen : null;
  return list ? { kitchen: 'home', list } : { kitchen: 'generic', list: genericKitchen };
}

function labelsFor({ steps, prep }: Timeline, { equipment }: Kitchen): Record<string, string> {
  const used = new Set([...steps, ...prep].map((step) => step.equipment));
  return Object.fromEntries(
    equipment.filter(({ id }) => used.has(id)).map(({ id, label }) => [id, label ?? id]),
  );
}

/** A meal still to come can be too late to start. One already eaten cannot. */
function lateFrom({ courses }: Plan, now: Date): string | undefined {
  const isAhead = courses.some(({ serveAt }) => Date.parse(serveAt) > now.getTime());
  return isAhead ? now.toISOString() : undefined;
}

/** A mark outlives the step it was made on, and counts again if a change to the plan brings it back. */
export async function prepMarks(env: Env, planId: string, { prep }: Timeline): Promise<Marks> {
  const current = new Set(prep.map(({ id }) => id));
  const marks = Object.entries(await marksOnPlan(env, planId));
  return Object.fromEntries(marks.filter(([id]) => current.has(id)));
}

/** The plan, with taking out what it is keeping in the freezer. That is private, and never saved. */
async function withDefrosting(env: Env, plan: Plan): Promise<Plan> {
  const kept = await keptBy(env, plan.id);
  if (kept.length === 0) return plan;
  const rows = defrostRows(kept, await listFrozen(env));
  return { ...plan, extraRows: [...(plan.extraRows ?? []), ...rows] };
}

type WorkedPlan = Omit<PlanTimeline, 'started'>;

async function work(
  env: Env,
  { plan, coming }: SavedPlan,
  { data, place }: { data: Library; place: CookMode },
): Promise<{ answer: WorkedPlan; list: Kitchen }> {
  const { recipes, foodSafety } = data;
  const { kitchen, list } = await kitchenFor(env, place);
  const built = buildTimeline(await withDefrosting(env, plan), recipes, list, { foodSafety });
  if (!built.ok) {
    refuseProblems('This plan no longer works with its recipes.', built.errors);
    throw new Error('A timeline failed without saying why');
  }
  const { timeline } = built;
  const { household } = await getHousehold(env);
  const answer: WorkedPlan = {
    timeline,
    clashes: findClashes(timeline.steps, list, {
      cooks: plan.cooks,
      now: lateFrom(plan, new Date()),
    }),
    needs: household
      ? brokenNeeds({ plan, recipes, household, coming: whoCounts(household, coming) })
      : [],
    equipmentLabels: labelsFor(timeline, list),
    kitchen,
    marks: await prepMarks(env, plan.id, timeline),
  };
  return { answer, list };
}

export async function timelineOf(env: Env, planId: string): Promise<PlanTimeline> {
  const saved = await requirePlan(env, planId);
  const { answer } = await work(env, saved, {
    data: await library(env),
    place: saved.plan.kitchen,
  });
  const cook = await cookUnderWay(env, planId);
  return { ...answer, started: startedBlocks(answer.timeline.prep, cook) };
}

export interface PlannedMeal extends WorkedPlan {
  plan: Plan;
  /** What the timeline was fitted to. Private: never sent to a device. */
  kitchenList: Kitchen;
  /** The lowest temperature for food kept hot. Null when nobody has set one. */
  hotHolding: HoldRule | null;
  /** What a probe can be said to be in. */
  foodKinds: FoodKind[];
  /** The timed steps in the order their recipes are written in, for a cook at its own pace. */
  written: string[];
  /** The commit of every recipe the timeline was made from. */
  pins: Record<string, string>;
}

/** What a cook starts from. It may be cooked somewhere other than was planned. */
export async function plannedTimeline(
  env: Env,
  planId: string,
  place: CookMode,
): Promise<PlannedMeal> {
  const saved = await requirePlan(env, planId);
  const data = await library(env);
  const { answer, list } = await work(env, saved, { data, place });
  const { steps, prep } = answer.timeline;
  const used = new Set([...steps, ...prep].map(({ recipeId }) => recipeId));
  const pins = Object.fromEntries(Object.entries(data.commits).filter(([id]) => used.has(id)));
  const hotHolding = data.foodSafety?.hotHolding ?? null;
  return {
    ...answer,
    plan: saved.plan,
    pins,
    written: writtenOrder(steps, data.recipes),
    kitchenList: list,
    hotHolding,
    foodKinds: foodKindsIn(data.foodSafety),
  };
}
