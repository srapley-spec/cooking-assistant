/** What a job may tell the model about a meal. No names, no sign-ins and nothing secret. */
import {
  genericKitchen,
  recipesIn,
  type Household,
  type Kitchen,
  type Plan,
  type Recipe,
  type RecipeMap,
} from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { recipesForMeal } from '../proposals/judge.ts';
import { allFeedback } from '../store/feedback.ts';
import { getKitchen } from '../store/kitchen.ts';

/** A dish's recipes, as this meal has them. */
export const mealRecipes = (plan: Plan, written: RecipeMap): Recipe[] =>
  recipesIn(plan, recipesForMeal(plan, written));

/** What has to be true for everybody eating, without saying who needs it. */
export function needsWithoutNames(household: Household | null) {
  const needs = household?.needs ?? [];
  const every = (lists: (string[] | undefined)[]) => [
    ...new Set(lists.flatMap((list) => list ?? [])),
  ];
  return {
    mustAvoid: every(needs.map(({ avoid }) => avoid)),
    mustSuit: every(needs.map(({ diet }) => diet)),
  };
}

export async function equipmentFor(env: Env, { kitchen }: Plan): Promise<Kitchen['equipment']> {
  const home = kitchen === 'home' ? (await getKitchen(env)).kitchen : null;
  return (home ?? genericKitchen).equipment;
}

/** What was said about these recipes before, without who said it. */
export async function feedbackAbout(env: Env, recipes: Recipe[]) {
  const ids = new Set(recipes.map(({ id }) => id));
  return (await allFeedback(env))
    .filter(({ target }) => target?.id.split('/').some((id) => ids.has(id)))
    .map(({ target, text, verdict }) => ({ about: target?.id, verdict, text }));
}
