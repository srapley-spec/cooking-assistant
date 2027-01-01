/** Who something new is being made for, and whether a recipe suits them. */
import {
  allergenFor,
  allergenInRecipe,
  eatersOf,
  flatten,
  needsBrokenBy,
  resolveRecipe,
  whoCounts,
  type Allergen,
  type AllergenFinding,
  type BrokenNeed,
  type Coming,
  type Draft,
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
  /** Whoever was picked, or whoever usually eats here. Without it nobody is listed yet. */
  coming: Coming | undefined;
}

export async function whoIsEating(env: Env, coming: Coming | undefined): Promise<Eating> {
  const { household } = coming ? await checkedComing(env, coming) : await getHousehold(env);
  return { household, coming: household ? whoCounts(household, coming) : undefined };
}

/** Who a draft was made for, now: somebody may have been taken off the list since. */
export async function whoItIsFor(env: Env, { eating }: Pick<Draft, 'eating'>): Promise<Eating> {
  const { household } = await getHousehold(env);
  if (!household) return { household, coming: undefined };
  const listed = [...household.people, ...household.groups].map(({ id }) => id);
  const ids = eating?.ids.filter((id) => listed.includes(id)) ?? [];
  return { household, coming: whoCounts(household, { ids, others: eating?.others ?? 0 }) };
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

interface NotMet {
  need: BrokenNeed;
  /** Only for an allergen the app keeps track of. */
  about?: { allergen: Allergen; found: AllergenFinding };
}

/** Each need these recipes break, with what was found of an allergen. */
function needsNotMet(recipes: Recipe[], { household, coming }: Eating): NotMet[] {
  if (!household) return [];
  return needsBrokenBy(recipes, { household, coming }).flatMap((need) => {
    const allergen = allergenFor(need.term);
    const recipe = recipes.find(({ id }) => id === need.recipeId);
    if (!allergen || !recipe) return [{ need }];
    const found = allergenInRecipe(recipe, allergen);
    return isLeftToAPerson(need.kind, found) ? [] : [{ need, about: { allergen, found } }];
  });
}

/** The words go back to the model, so they never say whose need it is. */
export const brokenNeeds = (recipes: Recipe[], eating: Eating): Problem[] =>
  needsNotMet(recipes, eating).map(({ need: { recipeId, kind, term }, about }) => ({
    path: `recipes/${recipeId}`,
    message: about ? whyRefused(kind, about.allergen, about.found) : WHY[kind](term),
  }));

/** The same, for the app's own screens only: it says who. */
export const whoCannotHaveIt = (recipes: Recipe[], eating: Eating): string[] => [
  ...new Set(needsNotMet(recipes, eating).map(({ need }) => need.message)),
];
