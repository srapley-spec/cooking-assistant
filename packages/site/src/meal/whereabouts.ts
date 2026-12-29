/** Where a screen is in its meal, in words. */
import { STAGES, type MealSoFar, type MealStage } from './meal-steps.ts';

/** The furthest stage the meal has got to. Adjusting and shopping can be left out, so are not. */
function reachedBy({ plan, cook }: MealSoFar): MealStage {
  if (cook) return cook.state === 'finished' ? 'after' : 'cook';
  return plan === undefined ? 'choose' : 'plan';
}

const nameOf = (wanted: MealStage): string =>
  STAGES.find(({ stage }) => stage === wanted)?.name ?? '';

const ANY_STAGE = 'Tap any stage, in any order.';

/** Where this is, in words. Until it is known how far the meal has got, that is left out. */
export function whereabouts(meal: MealSoFar, isKnown: boolean): string {
  const here = nameOf(meal.current);
  const reached = reachedBy(meal);
  if (!isKnown) return `You are on ${here}. ${ANY_STAGE}`;
  if (meal.cook?.state === 'prep') {
    return `You are on ${here}. Some of this meal’s prep has been started. ${ANY_STAGE}`;
  }
  if (reached === meal.current) {
    return `You are on ${here}, which is as far as this meal has got. ${ANY_STAGE}`;
  }
  const far =
    reached === 'after'
      ? 'This meal has been cooked.'
      : `This meal has got as far as ${nameOf(reached)}.`;
  return `You are looking at ${here}. ${far} ${ANY_STAGE}`;
}
