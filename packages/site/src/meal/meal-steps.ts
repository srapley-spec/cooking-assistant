/** The row that joins a meal's screens, from choosing it to talking it over. */
import type { BuyingProgress, MealCook } from '@cooking-assistant/core';
import type { MealStep } from '../components/meal-steps.tsx';
import { ROUTES, withQuery } from '../routes.ts';

export type MealStage = 'choose' | 'adjust' | 'plan' | 'shop' | 'cook' | 'after';

export interface MealSoFar {
  /** The one being looked at, or null where the meal is only listed. */
  current: MealStage | null;
  menu: string | undefined;
  plan: string | undefined;
  cook: MealCook | null;
  /** How much of its food has been dealt with, where that is known. */
  shopping?: BuyingProgress | undefined;
  /** It no longer works with its recipes. */
  isBroken?: boolean | undefined;
}

export const STAGES: { stage: MealStage; name: string }[] = [
  { stage: 'choose', name: 'Choose' },
  { stage: 'adjust', name: 'Adjust' },
  { stage: 'plan', name: 'Plan' },
  { stage: 'shop', name: 'Shop' },
  { stage: 'cook', name: 'Cook' },
  { stage: 'after', name: 'After' },
];

/** The cook, once there has been one to talk over. Prep on its own is not the meal. */
export const cookedAs = ({ cook }: Pick<MealSoFar, 'cook'>): string | undefined =>
  cook && cook.state !== 'prep' ? cook.id : undefined;

/** Every stage opens at any time. One the meal has not reached says what will be there. */
function hrefFor(stage: MealStage, meal: MealSoFar): string {
  const { menu, plan } = meal;
  if (stage === 'choose')
    return (menu ?? plan) ? withQuery(ROUTES.menu, { id: menu, plan }) : ROUTES.recipes;
  if (stage === 'after') {
    const id = cookedAs(meal);
    return withQuery(ROUTES.debrief, id ? { id } : { plan, menu });
  }
  if (plan === undefined) return withQuery(ROUTES[stage], { menu });
  // The adjust screen also opens on a cook's proposals, so it names what its id is.
  return withQuery(ROUTES[stage], stage === 'adjust' ? { plan } : { id: plan });
}

/** Done once all of it is in the house, which somebody has to have said. */
function shopProgress({ total, sent, have }: BuyingProgress): MealStep['progress'] {
  if (total > 0 && have === total) return 'done';
  return sent + have > 0 ? 'under-way' : null;
}

/** Shopping can be left out, so it counts only once some of it has been dealt with. */
export const hasShopped = ({ shopping }: Pick<MealSoFar, 'shopping'>): boolean =>
  shopping !== undefined && shopProgress(shopping) !== null;

function cookProgress({ cook }: MealSoFar): MealStep['progress'] {
  if (!cook) return null;
  return cook.state === 'finished' ? 'done' : 'under-way';
}

function planProgress(meal: MealSoFar): MealStep['progress'] {
  if (meal.isBroken) return 'needs-a-look';
  return cookedAs(meal) === undefined ? null : 'done';
}

/** Adjusting is optional, so nothing here claims that it was done. */
const PROGRESS: Partial<Record<MealStage, (meal: MealSoFar) => MealStep['progress']>> = {
  choose: (meal) => (meal.plan !== undefined || cookedAs(meal) !== undefined ? 'done' : null),
  plan: planProgress,
  shop: ({ shopping }) => (shopping ? shopProgress(shopping) : null),
  cook: cookProgress,
};

export const mealSteps = (meal: MealSoFar): MealStep[] =>
  STAGES.map(({ stage, name }) => ({
    name,
    href: hrefFor(stage, meal),
    current: stage === meal.current,
    progress: PROGRESS[stage]?.(meal) ?? null,
  }));
