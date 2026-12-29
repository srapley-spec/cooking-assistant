/** Where a screen is in its meal, in words. */
import { hasShopped, STAGES, type MealSoFar, type MealStage } from './meal-steps.ts';

/** A meal as one of its own screens shows it. */
export interface MealInView extends MealSoFar {
  current: MealStage;
}

/** The furthest stage the meal has got to. Adjusting can be left out, so never counts. */
function reachedBy(meal: MealInView): MealStage {
  const { plan, cook } = meal;
  if (cook) return cook.state === 'finished' ? 'after' : 'cook';
  if (hasShopped(meal)) return 'shop';
  return plan === undefined ? 'choose' : 'plan';
}

const nameOf = (wanted: MealStage): string =>
  STAGES.find(({ stage }) => stage === wanted)?.name ?? '';

const ANY_STAGE = 'Tap any stage, in any order.';

/** Where this is, in words. Until it is known how far the meal has got, that is left out. */
export function whereabouts(meal: MealInView, isKnown: boolean): string {
  const here = nameOf(meal.current);
  const reached = reachedBy(meal);
  if (!isKnown) return `You are on ${here}. ${ANY_STAGE}`;
  if (reached === meal.current) {
    return `You are on ${here}, which is as far as this meal has got. ${ANY_STAGE}`;
  }
  const far =
    reached === 'after'
      ? 'This meal has been cooked.'
      : `This meal has got as far as ${nameOf(reached)}.`;
  return `You are looking at ${here}. ${far} ${ANY_STAGE}`;
}
