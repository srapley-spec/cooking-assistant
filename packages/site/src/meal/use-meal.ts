import type { BuyingProgress, MealCook, MealPlace } from '@cooking-assistant/core';
import { useCallback, useEffect } from 'preact/hooks';
import type { ApiClient } from '../api/client.ts';
import { mealOfCook, mealOfPlan } from '../api/meals.ts';
import type { MealStep } from '../components/meal-steps.tsx';
import { useLoaded } from '../loading/use-loaded.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { useServices } from '../services.ts';
import { mealSteps, type MealStage } from './meal-steps.ts';

/** What a screen knows before asking. It is all there is to go on with no signal. */
export interface KnownMeal {
  menu?: string | undefined;
  plan?: string | undefined;
  /** Asks by cook, for a screen that is about one. */
  cookId?: string | undefined;
  /** For a screen that follows the cook live, so knows better than the last answer. */
  cook?: MealCook | undefined;
  /** For the screen that has its shopping list. */
  shopping?: BuyingProgress | undefined;
}

export interface Meal {
  steps: MealStep[];
  note: string | null;
  name: string;
  plan: string | undefined;
  cook: MealCook | null;
  cookHref: string;
  /** False until the Worker has said where the meal has got to, or could not. */
  settled: boolean;
  /** Whether it did say. */
  found: boolean;
}

const NOT_SAVED = 'Something you changed under Choose is not saved to this meal yet.';
const COOKING =
  'This meal is being cooked. Changing it here does not change the cook that is running.';
const COOKED = 'This meal has been cooked.';

function noteFor(stage: MealStage, cook: MealCook | null, unsaved: boolean): string | null {
  if (unsaved && stage !== 'choose') return NOT_SAVED;
  if (stage === 'cook' || stage === 'after') return null;
  if (cook?.state === 'cooking') return COOKING;
  return cook?.state === 'finished' ? COOKED : null;
}

const NOWHERE: MealPlace = { plan: null, menu: null, name: '', cook: null };

/** What the Worker said, with what the screen knew where it said nothing. */
function together(known: KnownMeal, place: MealPlace | null) {
  const said = place ?? NOWHERE;
  return {
    menu: said.menu ?? known.menu,
    plan: said.plan ?? known.plan,
    name: said.name,
    cook: known.cook ?? said.cook,
  };
}

async function placeOf(api: ApiClient, cook: string | undefined, plan: string | undefined) {
  if (cook !== undefined) return mealOfCook(api, cook);
  return plan === undefined ? null : mealOfPlan(api, plan);
}

/** Where a meal has got to, for the row of stages on each of its screens. */
export function useMeal(current: MealStage, known: KnownMeal): Meal {
  const { api, drafts, platform } = useServices();
  const { cookId, plan: planId } = known;
  const about = cookId ?? planId;
  const load = useCallback(async () => {
    const place = await placeOf(api, cookId, planId);
    return { about, place };
  }, [api, about, cookId, planId]);
  const { state, reload } = useLoaded(load, { keep: true });
  // It may have been started, or finished, while this screen was out of sight.
  useEffect(() => platform.on('app.foreground', reload), [platform, reload]);

  // The answer about the meal before this one says nothing of this one.
  const answer = state.kind === 'ready' && state.value.about === about ? state.value : null;
  const place = answer?.place ?? null;
  const { menu, plan, cook, name } = together(known, place);
  return {
    steps: mealSteps({ current, menu, plan, cook, shopping: known.shopping }),
    note: noteFor(current, cook, plan !== undefined && drafts.has(plan)),
    name,
    plan,
    cook,
    cookHref: withQuery(ROUTES.cook, { id: plan }),
    settled: state.kind === 'failed' || answer !== null,
    found: place !== null,
  };
}
