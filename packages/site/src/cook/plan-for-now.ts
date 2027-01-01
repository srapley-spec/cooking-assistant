/** Puts one dish on today, timed from now, without starting it. */
import type { ListedPlan, Library, Recipe, SavedPlan, TimelineStep } from '@cooking-assistant/core';
import { resized, toSizedPlan, type Size } from '../amounts/how-much-view.ts';
import type { ApiClient } from '../api/client.ts';
import { createPlan, getPlans, getTimeline, removePlan, savePlan } from '../api/plans.ts';
import settings from '../config/meal.json';
import { addDays, dateOf, timeOf } from '../format/time.ts';
import { movePlan } from '../meal/move-plan.ts';
import { newDraft } from '../menu/meal-draft.ts';
import { dishAlone, onlyDish, sourceOf } from '../menu/meal-source.ts';

const MINUTE = 60_000;

type Asker = Pick<ApiClient, 'ask'>;

export interface DishNow {
  recipe: Recipe;
  library: Library;
  now: number;
  /** How much to make, when somebody has said. */
  size?: Size | undefined;
}

/** When the first step begins: soon, on a time that is easy to read off a clock. */
export function firstStepAt(now: number): number {
  const every = settings.startOnMinutes * MINUTE;
  return Math.ceil((now + settings.minutesToGetReady * MINUTE) / every) * every;
}

/** When its cooking begins, or when it is eaten if nothing in it has a time. */
const firstStepOf = (
  { plan }: Pick<SavedPlan, 'plan'>,
  steps: readonly Pick<TimelineStep, 'start'>[],
): number =>
  Math.min(
    ...[...steps.map(({ start }) => start), ...plan.courses.map(({ serveAt }) => serveAt)].map(
      Date.parse,
    ),
  );

/**
 * Its first step is today, or as soon as one asked for now would be: just before midnight, soon is
 * tomorrow. One that no longer works with its recipe cannot be timed, so it is not the one asked for.
 */
const startsNowOrToday = (api: Asker, saved: ListedPlan, now: number): Promise<boolean> =>
  getTimeline(api, saved.plan.id).then(
    ({ timeline }) => {
      const first = firstStepOf(saved, timeline.steps);
      return dateOf(first) === dateOf(now) || first <= firstStepAt(now);
    },
    () => false,
  );

/**
 * This dish on its own, being cooked or already on today. A meal is on the day it is eaten, so
 * one that is cooked tonight and ready after midnight is on tomorrow.
 */
async function alreadyToday(api: Asker, { recipe, library, now }: DishNow) {
  const today = dateOf(now);
  const alone = (await getPlans(api)).filter(
    ({ plan, cook }) =>
      cook?.state !== 'finished' && onlyDish(sourceOf(plan, library)) === recipe.id,
  );
  // It may have run on past the end of its own day.
  const cooking = alone.find(({ cook }) => cook?.state === 'cooking');
  if (cooking) return cooking;
  const onToday = alone.find(({ plan }) => plan.date === today);
  if (onToday) return onToday;
  const next = alone.filter(({ plan }) => plan.date === addDays(today, 1));
  const starts = await Promise.all(next.map((saved) => startsNowOrToday(api, saved, now)));
  return next.find((_, index) => starts[index]);
}

function eatenNow({ recipe, library, now, size }: DishNow) {
  const source = dishAlone(recipe);
  const draft = newDraft(source, now);
  const serveAt = Object.fromEntries(source.courses.map(({ id }) => [id, timeOf(now)]));
  return toSizedPlan(source, { ...draft, serveAt }, library.recipes, { size });
}

/** How long it takes is the Worker's to say, because only it knows the kitchen. */
async function timeFromNow(api: Asker, saved: SavedPlan, now: number): Promise<void> {
  const { timeline } = await getTimeline(api, saved.plan.id);
  const minutes = Math.round((firstStepAt(now) - firstStepOf(saved, timeline.steps)) / MINUTE);
  const plan = movePlan(saved.plan, minutes);
  await savePlan(api, { revision: saved.revision, plan });
}

/**
 * Answers the plan's id. Asking again uses the meal already on today rather than adding a second,
 * with the amounts asked for this time, and a meal that is being cooked is left as it is.
 */
export async function planForNow(api: Asker, dish: DishNow): Promise<string> {
  const already = await alreadyToday(api, dish);
  if (already) {
    if (already.cook?.state === 'cooking') return already.plan.id;
    const plan = dish.size ? resized(already, dish.library, dish.size) : already.plan;
    await timeFromNow(api, { ...already, plan }, dish.now);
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
