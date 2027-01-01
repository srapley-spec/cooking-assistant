/** What a job may tell the model about a meal. No names, no sign-ins and nothing secret. */
import {
  genericKitchen,
  needsThatCount,
  omit,
  recipesIn,
  type Coming,
  type Household,
  type Kitchen,
  type Measured,
  type Plan,
  type Recipe,
  type RecipeMap,
} from '@cooking-assistant/core';
import { measuredAtHome } from '../cooks/measured.ts';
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
export const mealFacts = ({
  kitchen,
  headCount,
  courses,
  choices,
  amounts,
  adaptations,
}: Plan) => ({
  ...{ kitchen, headCount, choices },
  ...(amounts && { howMuch: amounts }),
  courses: courses.map(({ id, serveAt, dishes }) => ({ id, serveAt, dishes })),
  changes: withoutReasons(adaptations),
});

/** What has to be true for everybody eating, without saying who needs it. */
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

type Equipment = Kitchen['equipment'];

export async function equipmentFor(env: Env, { kitchen }: Plan): Promise<Equipment> {
  const home = kitchen === 'home' ? (await getKitchen(env)).kitchen : null;
  return (home ?? genericKitchen).equipment;
}

interface AtHome {
  equipment: Omit<Equipment[number], 'model'>[];
  probes: number;
  /** False while it is only an ordinary kitchen. */
  isOurKitchen: boolean;
  /** What the equipment really did at earlier meals, newest first. */
  measured: Measured[];
}

/**
 * The equipment and probes at home, for a job that writes a recipe. It leaves out the makes and
 * models, because a recipe that names one is refused (data/privacy.ts).
 */
export async function equipmentAtHome(env: Env): Promise<AtHome> {
  const { kitchen } = await getKitchen(env);
  const listed = kitchen !== null && kitchen.equipment.length > 0;
  const { equipment, probes } = listed ? kitchen : genericKitchen;
  return {
    equipment: equipment.map((one) => omit(one, ['model'])),
    probes,
    isOurKitchen: listed,
    measured: listed ? await measuredAtHome(env) : [],
  };
}

/** What was said about these recipes before, without who said it or any name they used. */
export async function feedbackAbout(env: Env, recipes: Recipe[], household: Household | null) {
  const { hide } = pseudonyms(household ?? NOBODY);
  const ids = new Set(recipes.map(({ id }) => id));
  return (await allFeedback(env))
    .filter(({ target }) => target?.id.split('/').some((id) => ids.has(id)))
    .map(({ target, text, verdict }) => ({ about: target?.id, verdict, text: hide(text) }));
}
