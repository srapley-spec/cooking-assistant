/** The row that joins a meal's screens: choose, adjust, plan, shop, cook. */
import type { MealStep } from '../components/meal-steps.tsx';
import { ROUTES, withQuery } from '../routes.ts';

export type MealStage = 'choose' | 'adjust' | 'plan' | 'shop' | 'cook';

export interface MealPlace {
  current: MealStage;
  menu: string | undefined;
  /** Until a plan exists there is nothing past the first step to open. */
  plan: string | undefined;
}

const STAGES: { stage: MealStage; name: string; path: string }[] = [
  { stage: 'choose', name: 'Choose', path: ROUTES.menu },
  { stage: 'adjust', name: 'Adjust', path: ROUTES.adjust },
  { stage: 'plan', name: 'Plan', path: ROUTES.plan },
  { stage: 'shop', name: 'Shop', path: ROUTES.shop },
  { stage: 'cook', name: 'Cook', path: ROUTES.cook },
];

function hrefFor(stage: MealStage, path: string, { menu, plan }: MealPlace): string | null {
  if (stage === 'choose') return withQuery(path, { id: menu, plan });
  if (plan === undefined) return null;
  // The adjust screen also opens on a cook's proposals, so it names what its id is.
  return withQuery(path, stage === 'adjust' ? { plan } : { id: plan });
}

/** Adjusting and shopping are optional, so a step passed is not claimed as done unless it had to be. */
const REQUIRED: readonly MealStage[] = ['choose', 'plan'];

export function mealSteps(place: MealPlace): MealStep[] {
  const reached = STAGES.findIndex(({ stage }) => stage === place.current);
  return STAGES.map(({ stage, name, path }, index) => ({
    name,
    href: hrefFor(stage, path, place),
    state:
      index === reached
        ? 'current'
        : index < reached && REQUIRED.includes(stage)
          ? 'done'
          : 'ahead',
  }));
}
