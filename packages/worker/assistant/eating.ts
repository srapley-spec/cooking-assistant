/** Who something new is being made for, and whether a recipe suits them. */
import {
  eatersOf,
  flatten,
  needsBrokenBy,
  resolveRecipe,
  type Coming,
  type Household,
  type NeedKind,
  type Problem,
  type Recipe,
  type RecipeMap,
  type Said,
} from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { checkedComing } from '../meals/plans.ts';
import { getHousehold } from '../store/household.ts';

/** What a job about something new is told besides the person's words. */
export interface Discussed {
  coming?: Coming | undefined;
  said?: Said[] | undefined;
}

export interface Eating {
  household: Household | null;
  /** Without it, everybody listed counts. */
  coming: Coming | undefined;
}

export async function whoIsEating(env: Env, coming: Coming | undefined): Promise<Eating> {
  if (coming) return checkedComing(env, coming);
  const { household } = await getHousehold(env);
  return { household, coming: undefined };
}

export const howMany = ({ household, coming }: Eating): number | undefined =>
  household && coming ? eatersOf(coming, household).length : undefined;

/** A recipe and every part in it, or null if one cannot be found, so that nobody calls it safe. */
export function withParts(id: string, known: RecipeMap): Recipe[] | null {
  const resolution = resolveRecipe(id, known);
  return resolution.ok ? flatten(resolution.resolved).map(({ recipe }) => recipe) : null;
}

const WHY: Readonly<Record<NeedKind, (term: string) => string>> = {
  contains: (term) => `it contains something somebody eating cannot have: ${term}`,
  mentions: (term) =>
    `an ingredient or its note names something somebody eating cannot have: ${term}`,
  unsuitable: (term) => `it has to be ${term}, and to list that in diet`,
  'not-recorded': (term) => `it has to list what it contains and the diets it suits, for: ${term}`,
};

/** The words go back to the model, so they never say whose need it is. */
export function brokenNeeds(recipes: Recipe[], { household, coming }: Eating): Problem[] {
  if (!household) return [];
  return needsBrokenBy(recipes, { household, coming }).map(({ recipeId, kind, term }) => ({
    path: `recipes/${recipeId}`,
    message: WHY[kind](term),
  }));
}
