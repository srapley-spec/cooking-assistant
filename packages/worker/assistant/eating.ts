/** Who something new is being made for, and whether a recipe suits them. */
import {
  allergenFor,
  allergenInRecipe,
  eatersOf,
  flatten,
  needsBrokenBy,
  resolveRecipe,
  type Allergen,
  type AllergenFinding,
  type Coming,
  type Household,
  type NeedKind,
  type Problem,
  type Recipe,
  type RecipeMap,
  type Said,
} from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { whoCounts } from '../meals/eating.ts';
import { checkedComing } from '../meals/plans.ts';
import { getHousehold } from '../store/household.ts';

/** What a job about something new is told besides the person's words. */
export interface Discussed {
  coming?: Coming | undefined;
  said?: Said[] | undefined;
}

export interface Eating {
  household: Household | null;
  /** Whoever was picked, or whoever usually eats here. Without it nobody is listed yet. */
  coming: Coming | undefined;
}

export async function whoIsEating(env: Env, coming: Coming | undefined): Promise<Eating> {
  if (coming) return checkedComing(env, coming);
  const { household } = await getHousehold(env);
  return { household, coming: household ? whoCounts(household, undefined) : undefined };
}

/** Undefined when nobody is known to be eating. */
export function howMany({ household, coming }: Eating): number | undefined {
  const eaters = household && coming ? eatersOf(coming, household) : [];
  return eaters.length > 0 ? eaters.length : undefined;
}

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

/**
 * Only a person can check for an allergen the app keeps track of, and nobody has checked this yet.
 * So here it is enough that the recipe claims to be free of it. It is still shown as not checked.
 */
const isLeftToAPerson = (kind: NeedKind, found: AllergenFinding): boolean =>
  kind === 'not-recorded' && found.isClaimed;

function whyRefused(kind: NeedKind, allergen: Allergen, { foods }: AllergenFinding): string {
  if (kind === 'contains') {
    return `it contains ${allergen.name}, by these words: ${foods.join(', ')}. If one is ${allergen.free}, say so in the same words`;
  }
  return `it has to be ${allergen.free}, and to list that in diet. A recipe there was already that does not list it cannot be used`;
}

/** The words go back to the model, so they never say whose need it is. */
export function brokenNeeds(recipes: Recipe[], { household, coming }: Eating): Problem[] {
  if (!household) return [];
  return needsBrokenBy(recipes, { household, coming }).flatMap(({ recipeId, kind, term }) => {
    const path = `recipes/${recipeId}`;
    const allergen = allergenFor(term);
    const recipe = recipes.find(({ id }) => id === recipeId);
    if (!allergen || !recipe) return [{ path, message: WHY[kind](term) }];
    const found = allergenInRecipe(recipe, allergen);
    return isLeftToAPerson(kind, found)
      ? []
      : [{ path, message: whyRefused(kind, allergen, found) }];
  });
}
