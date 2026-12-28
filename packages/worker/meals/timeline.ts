import {
  brokenNeeds,
  buildTimeline,
  findClashes,
  genericKitchen,
  type Kitchen,
  type Plan,
  type PlanTimeline,
  type SavedPlan,
  type Timeline,
} from '@cooking-assistant/core';
import { refuseProblems } from '../api/api-error.ts';
import { library, type DataLibrary } from '../data/library.ts';
import type { Env } from '../env.ts';
import { getHousehold } from '../store/household.ts';
import { getKitchen } from '../store/kitchen.ts';
import { requirePlan } from './plans.ts';

type UsedKitchen = Pick<PlanTimeline, 'kitchen'> & { list: Kitchen };

/** The home list for a meal at home, once there is one. Anywhere else, an ordinary kitchen. */
async function kitchenFor(env: Env, { kitchen: place }: Plan): Promise<UsedKitchen> {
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

async function work(
  env: Env,
  { plan, coming }: SavedPlan,
  data: DataLibrary,
): Promise<PlanTimeline> {
  const { recipes, foodSafety } = data;
  const { kitchen, list } = await kitchenFor(env, plan);
  const built = buildTimeline(plan, recipes, list, { foodSafety });
  if (!built.ok) {
    refuseProblems('This plan no longer works with its recipes.', built.errors);
    throw new Error('A timeline failed without saying why');
  }
  const { timeline } = built;
  const { household } = await getHousehold(env);
  return {
    timeline,
    clashes: findClashes(timeline.steps, list, {
      cooks: plan.cooks,
      now: lateFrom(plan, new Date()),
    }),
    needs: household ? brokenNeeds({ plan, recipes, household, coming }) : [],
    equipmentLabels: labelsFor(timeline, list),
    kitchen,
  };
}

export async function timelineOf(env: Env, planId: string): Promise<PlanTimeline> {
  return work(env, await requirePlan(env, planId), await library(env));
}

export interface PlannedMeal extends PlanTimeline {
  plan: Plan;
  /** The commit of every recipe the timeline was made from. */
  pins: Record<string, string>;
}

/** What a cook starts from. */
export async function plannedTimeline(env: Env, planId: string): Promise<PlannedMeal> {
  const saved = await requirePlan(env, planId);
  const data = await library(env);
  const planned = await work(env, saved, data);
  const { steps, prep } = planned.timeline;
  const used = new Set([...steps, ...prep].map(({ recipeId }) => recipeId));
  const pins = Object.fromEntries(Object.entries(data.commits).filter(([id]) => used.has(id)));
  return { ...planned, plan: saved.plan, pins };
}
