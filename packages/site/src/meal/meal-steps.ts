/** The row that joins a meal's screens, from choosing it to talking it over. */
import type { MealCook } from '@cooking-assistant/core';
import type { MealStep } from '../components/meal-steps.tsx';
import { ROUTES, withQuery } from '../routes.ts';

export type MealStage = 'choose' | 'adjust' | 'plan' | 'shop' | 'cook' | 'after';

export interface MealSoFar {
  current: MealStage;
  menu: string | undefined;
  plan: string | undefined;
  cook: MealCook | null;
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
  if (stage === 'choose') return menu ? withQuery(ROUTES.menu, { id: menu, plan }) : ROUTES.recipes;
  if (stage === 'after') {
    const id = cookedAs(meal);
    return withQuery(ROUTES.debrief, id ? { id } : { plan, menu });
  }
  if (plan === undefined) return withQuery(ROUTES[stage], { menu });
  // The adjust screen also opens on a cook's proposals, so it names what its id is.
  return withQuery(ROUTES[stage], stage === 'adjust' ? { plan } : { id: plan });
}

/** Adjusting and shopping are optional, so nothing here claims that either was done. */
function progressOf(stage: MealStage, { plan, cook }: MealSoFar): MealStep['progress'] {
  const isCooked = cook !== null && cook.state !== 'prep';
  if (stage === 'choose' && (plan !== undefined || isCooked)) return 'done';
  if (stage === 'plan' && isCooked) return 'done';
  if (stage === 'cook' && cook) return cook.state === 'finished' ? 'done' : 'under-way';
  return null;
}

export const mealSteps = (meal: MealSoFar): MealStep[] =>
  STAGES.map(({ stage, name }) => ({
    name,
    href: hrefFor(stage, meal),
    current: stage === meal.current,
    progress: progressOf(stage, meal),
  }));
