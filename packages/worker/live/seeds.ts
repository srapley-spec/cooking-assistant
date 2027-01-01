import { genericKitchen, paceOf, type CookMode, type LiveStep } from '@cooking-assistant/core';
import example from '../data/example-cook.json';
import type { Env } from '../env.ts';
import { newMealId } from '../meals/plans.ts';
import { plannedTimeline, type PlannedMeal } from '../meals/timeline.ts';
import { liveStep } from './planned-step.ts';
import type { CookSeed } from './record.ts';
import { later, MINUTE, SECOND } from './time.ts';

type Timed<T> = Omit<T, 'start' | 'end' | 'dueBy'> & {
  start: number;
  end: number;
  dueBy?: number;
};

const EXAMPLES: Record<string, { courses: { name: string; serveAt: number }[]; steps: unknown }> = {
  example,
};

/** An invented cook, for trying the app without a plan. Its clock starts when the cook does. */
function exampleSeed(name: string, mode: CookMode, now: string): CookSeed | undefined {
  const found = Object.hasOwn(EXAMPLES, name) ? EXAMPLES[name] : undefined;
  if (!found) return undefined;
  // Core moves times in whole seconds, so a plan starts on one.
  const begin = new Date(Math.floor(Date.parse(now) / SECOND) * SECOND).toISOString();
  const at = (minutes: number) => later(begin, minutes * MINUTE);
  return {
    id: `${name}-${crypto.randomUUID()}`,
    plan: null,
    pins: {},
    prep: [],
    prepOnly: false,
    mode,
    courses: found.courses.map(({ name, serveAt }) => ({ name, serveAt: at(serveAt) })),
    steps: (found.steps as Timed<LiveStep>[]).map(({ dueBy, ...step }) => ({
      ...step,
      start: at(step.start),
      end: at(step.end),
      ...(dueBy !== undefined && { dueBy: at(dueBy) }),
    })),
    kitchen: genericKitchen,
    hotHolding: example.hotHolding,
    foodKinds: example.foodKinds,
  };
}

/**
 * A stored plan, at the times it was planned for. Steps for the day before or that morning
 * have no time, so they are marked on the plan and only recorded in the cook.
 */
export function plannedSeed(meal: PlannedMeal, mode: CookMode): CookSeed {
  const { plan, timeline, pins, marks, kitchenList, hotHolding, foodKinds, written } = meal;
  return {
    // Not made from the plan's id, because a cook's record is public and a plan is private.
    id: newMealId(plan),
    ...{ plan: plan.id, pins, mode, prepOnly: false, pace: paceOf(plan), listed: written },
    courses: plan.courses.map(({ name, serveAt }) => ({ name, serveAt: later(serveAt, 0) })),
    prep: timeline.prep.map(({ id, recipeId, text }) => {
      const marked = marks[id];
      return { id, recipeId, text, ...(marked && { marked }) };
    }),
    steps: timeline.steps.map(liveStep),
    kitchen: kitchenList,
    hotHolding,
    foodKinds,
  };
}

/** What a new cook starts from. */
export const seedFor = async (
  env: Env,
  { plan, mode, now }: { plan: string; mode: CookMode; now: string },
): Promise<CookSeed> =>
  exampleSeed(plan, mode, now) ?? plannedSeed(await plannedTimeline(env, plan, mode), mode);
