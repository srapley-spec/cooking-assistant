import type { BuyingProgress, MealCook, MealPlace } from '@cooking-assistant/core';
import { useCallback, useEffect } from 'preact/hooks';
import type { ApiClient } from '../api/client.ts';
import { mealOfCook, mealOfPlan } from '../api/meals.ts';
import type { MealHeading } from '../components/meal-header.tsx';
import { formatMeal } from '../format/meal.ts';
import { useLoaded } from '../loading/use-loaded.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { useServices } from '../services.ts';
import { mealSteps, type MealStage } from './meal-steps.ts';
import { whereabouts } from './whereabouts.ts';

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

export interface Meal extends MealHeading {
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

function noteFor(stage: MealStage, cook: MealCook | null, unsaved: boolean): string | null {
  if (unsaved && stage !== 'choose') return NOT_SAVED;
  if (stage === 'cook' || stage === 'after') return null;
  return cook?.state === 'cooking' ? COOKING : null;
}

const NOWHERE: MealPlace = { plan: null, menu: null, name: '', date: null, cook: null };

/** What the Worker said, with what the screen knew where it said nothing. */
function together(known: KnownMeal, place: MealPlace | null) {
  const said = place ?? NOWHERE;
  return {
    menu: said.menu ?? known.menu,
    plan: said.plan ?? known.plan,
    title: formatMeal(said),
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
  const { title, ...rest } = together(known, place);
  const soFar = { ...rest, shopping: known.shopping };
  const { plan, cook } = soFar;
  // A meal with nothing saved has nothing to ask about: it is still being chosen.
  const isKnown = about === undefined || place !== null || known.cook !== undefined;
  return {
    steps: mealSteps({ current, ...soFar }),
    where: whereabouts({ current, ...soFar }, isKnown),
    note: noteFor(current, cook, plan !== undefined && drafts.has(plan)),
    title,
    plan,
    cook,
    cookHref: withQuery(ROUTES.cook, { id: plan }),
    settled: state.kind === 'failed' || answer !== null,
    found: place !== null,
  };
}
