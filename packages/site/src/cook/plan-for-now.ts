/** Puts one dish on today, timed from now, without starting it. */
import type { ListedPlan, Library, Recipe, SavedPlan, TimelineStep } from '@cooking-assistant/core';
import type { ApiClient } from '../api/client.ts';
import { createPlan, getPlans, getTimeline, removePlan, savePlan } from '../api/plans.ts';
import settings from '../config/meal.json';
import { dateOf, timeOf } from '../format/time.ts';
import { movePlan } from '../meal/move-plan.ts';
import { newDraft, toPlan } from '../menu/meal-draft.ts';
import { dishAlone, onlyDish, sourceOf } from '../menu/meal-source.ts';

const MINUTE = 60_000;

type Asker = Pick<ApiClient, 'ask'>;

export interface DishNow {
  recipe: Recipe;
  library: Library;
  now: number;
}

/** When the first step begins: soon, on a time that is easy to read off a clock. */
export function firstStepAt(now: number): number {
  const every = settings.startOnMinutes * MINUTE;
  return Math.ceil((now + settings.minutesToGetReady * MINUTE) / every) * every;
}

/** How far a meal has to move for its first step to begin then. */
export function minutesToMove(
  { plan }: Pick<SavedPlan, 'plan'>,
  steps: readonly Pick<TimelineStep, 'start'>[],
  now: number,
): number {
  const times = [...steps.map(({ start }) => start), ...plan.courses.map(({ serveAt }) => serveAt)];
  return Math.round((firstStepAt(now) - Math.min(...times.map(Date.parse))) / MINUTE);
}

/** This dish on its own, already on today and not cooked yet. */
const alreadyToday = (plans: ListedPlan[], { recipe, library, now }: DishNow) =>
  plans.find(
    ({ plan, cook }) =>
      plan.date === dateOf(now) &&
      cook?.state !== 'finished' &&
      onlyDish(sourceOf(plan, library)) === recipe.id,
  );

function eatenNow({ recipe, library, now }: DishNow) {
  const source = dishAlone(recipe);
  const draft = newDraft(source, now);
  const serveAt = Object.fromEntries(source.courses.map(({ id }) => [id, timeOf(now)]));
  return toPlan(source, { ...draft, serveAt }, library.recipes);
}

/** How long it takes is the Worker's to say, because only it knows the kitchen. */
async function timeFromNow(api: Asker, saved: SavedPlan, now: number): Promise<void> {
  const { timeline } = await getTimeline(api, saved.plan.id);
  const plan = movePlan(saved.plan, minutesToMove(saved, timeline.steps, now));
  await savePlan(api, { revision: saved.revision, plan });
}

/**
 * Answers the plan's id. Asking again uses the meal already on today rather than adding a second,
 * and a meal that is being cooked is left as it is.
 */
export async function planForNow(api: Asker, dish: DishNow): Promise<string> {
  const already = alreadyToday(await getPlans(api), dish);
  if (already) {
    if (already.cook?.state !== 'cooking') await timeFromNow(api, already, dish.now);
    return already.plan.id;
  }
  const made = await createPlan(api, eatenNow(dish));
  try {
    await timeFromNow(api, made, dish.now);
  } catch (error) {
    // Left there, it would be on today at a time nobody chose. Why it failed is what to say.
    await removePlan(api, made.plan.id).catch(() => undefined);
    throw error;
  }
  return made.plan.id;
}
