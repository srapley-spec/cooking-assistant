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

/** Only the Shop screen knows of any shopping, so on the others a planned meal may be further on. */
function progressOf(reached: MealStage): string {
  if (reached === 'plan') return 'This meal is planned.';
  if (reached === 'after') return 'This meal has been cooked.';
  return `This meal has got as far as ${nameOf(reached)}.`;
}

/** Where this is, in words. Until it is known how far the meal has got, that is left out. */
export function whereabouts(meal: MealInView, isKnown: boolean): string {
  const here = nameOf(meal.current);
  if (!isKnown) return `You are on ${here}. ${ANY_STAGE}`;
  if (meal.cook?.state === 'prep') {
    return `You are on ${here}. Some of this meal’s prep has been started. ${ANY_STAGE}`;
  }
  const reached = reachedBy(meal);
  if (reached !== meal.current) {
    return `You are looking at ${here}. ${progressOf(reached)} ${ANY_STAGE}`;
  }
  if (reached === 'plan') return `You are on ${here}. ${progressOf(reached)} ${ANY_STAGE}`;
  return `You are on ${here}, which is as far as this meal has got. ${ANY_STAGE}`;
}
