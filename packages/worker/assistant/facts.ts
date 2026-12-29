/** What a job may tell the model about a meal. No names, no sign-ins and nothing secret. */
import {
  genericKitchen,
  needsThatCount,
  recipesIn,
  type Coming,
  type Household,
  type Kitchen,
  type Plan,
  type Recipe,
  type RecipeMap,
} from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { withoutReasons } from '../meals/reasons.ts';
import { recipesForMeal } from '../proposals/judge.ts';
import { allFeedback } from '../store/feedback.ts';
import { getKitchen } from '../store/kitchen.ts';
import { NOBODY, pseudonyms } from './pseudonyms.ts';

/** A dish's recipes, as this meal has them. */
export const mealRecipes = (plan: Plan, written: RecipeMap): Recipe[] =>
  recipesIn(plan, recipesForMeal(plan, written));

/** The meal without anything a person wrote about it: its name, its reasons and its own rows. */
export const mealFacts = ({ kitchen, headCount, courses, choices, adaptations }: Plan) => ({
  ...{ kitchen, headCount, choices },
  courses: courses.map(({ id, serveAt, dishes }) => ({ id, serveAt, dishes })),
  changes: withoutReasons(adaptations),
});

/** What has to be true for everybody eating, or everybody listed, without saying who needs it. */
export function needsWithoutNames(household: Household | null, coming?: Coming) {
  const needs = household ? needsThatCount({ household, coming }) : [];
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

/** What was said about these recipes before, without who said it or any name they used. */
export async function feedbackAbout(env: Env, recipes: Recipe[], household: Household | null) {
  const { hide } = pseudonyms(household ?? NOBODY);
  const ids = new Set(recipes.map(({ id }) => id));
  return (await allFeedback(env))
    .filter(({ target }) => target?.id.split('/').some((id) => ids.has(id)))
    .map(({ target, text, verdict }) => ({ about: target?.id, verdict, text: hide(text) }));
}
