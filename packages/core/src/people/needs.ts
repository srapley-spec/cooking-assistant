import { adaptRecipes } from '../meal/adapt.ts';
import type { Coming, Household, Need, Plan, Recipe, RecipeMap } from '../types.ts';
import { eatersOf, isAbout } from './eaters.ts';
import { recipesIn } from './recipes-in.ts';
import { isSame, mayBe, names } from './words.ts';

/**
 * `contains`: the recipe says so. `mentions`: an ingredient names it, though the recipe does not
 * say so. `unsuitable`: the recipe lists its diets, and this is not one. `not-recorded`: the
 * recipe does not say, so nobody can call it safe.
 */
export type NeedKind = 'contains' | 'mentions' | 'unsuitable' | 'not-recorded';

export interface BrokenNeed {
  needId: string;
  /** The person or group whose need it is. */
  who: string;
  recipeId: string;
  kind: NeedKind;
  /** What they cannot have, or the diet it has to suit. */
  term: string;
  /** Ready to show. It names the person, so it never leaves the private store's own screens. */
  message: string;
}

export interface Eating {
  household: Household;
  /** Without it, everyone's needs count. */
  coming?: Coming | null | undefined;
}

export interface NeedsInput extends Eating {
  plan: Plan;
  recipes: RecipeMap;
}

type Finding = Pick<BrokenNeed, 'kind' | 'term' | 'message'>;

/** A dish that only gathers its parts has nothing of its own to declare. */
const isOnlyParts = ({ ingredients, parts = [] }: Recipe) =>
  ingredients.length === 0 && parts.length > 0;

function avoidFinding(recipe: Recipe, term: string, who: string): Finding[] {
  const { name, contains, ingredients } = recipe;
  const declared = contains?.find((entry) => mayBe(entry, term));
  if (declared !== undefined) {
    const message = `${name} contains ${declared}. ${who} can’t have ${term}.`;
    return [{ kind: 'contains', term, message }];
  }
  const used = ingredients.find(({ item, note = '' }) => names(item, term) || names(note, term));
  if (used) {
    const message = `${name} uses “${used.item}”. ${who} can’t have ${term}.`;
    return [{ kind: 'mentions', term, message }];
  }
  if (contains || isOnlyParts(recipe)) return [];
  const message = `${name} doesn’t say whether it contains ${term}. ${who} can’t have it, so check.`;
  return [{ kind: 'not-recorded', term, message }];
}

function dietFinding(recipe: Recipe, term: string, who: string): Finding[] {
  const { name, diet } = recipe;
  if (diet?.some((entry) => isSame(entry, term))) return [];
  if (diet) {
    return [{ kind: 'unsuitable', term, message: `${name} isn’t ${term}. ${who} needs it to be.` }];
  }
  if (isOnlyParts(recipe)) return [];
  const message = `${name} doesn’t say whether it is ${term}. ${who} needs it to be, so check.`;
  return [{ kind: 'not-recorded', term, message }];
}

/**
 * Whether any recipe says anything about what a need names. One that is misspelt matches nothing,
 * so it would never warn anybody.
 */
export const isNeedKnown = ({ avoid = [], diet = [] }: Need, recipes: RecipeMap): boolean => {
  const all = Object.values(recipes);
  const isFound = (term: string) =>
    all.some((recipe) =>
      avoidFinding(recipe, term, '').some(({ kind }) => kind !== 'not-recorded'),
    );
  const isListed = (term: string) =>
    all.some((recipe) => recipe.diet?.some((entry) => isSame(entry, term)));
  return avoid.every(isFound) && diet.every(isListed);
};

const findingsFor = (recipe: Recipe, { avoid = [], diet = [] }: Need, who: string): Finding[] => [
  ...avoid.flatMap((term) => avoidFinding(recipe, term, who)),
  ...diet.flatMap((term) => dietFinding(recipe, term, who)),
];

/** The needs of whoever is eating. */
export function needsThatCount({ household, coming }: Eating): Need[] {
  if (!coming) return household.needs;
  const eaters = eatersOf(coming, household);
  return household.needs.filter(({ who }) => eaters.some((eater) => isAbout(who, eater)));
}

/** Every need these recipes break, or might. Nothing here can be turned off. */
export function needsBrokenBy(recipes: readonly Recipe[], eating: Eating): BrokenNeed[] {
  const { people, groups } = eating.household;
  const nameOf = (who: string) => [...people, ...groups].find(({ id }) => id === who)?.name ?? who;
  return needsThatCount(eating).flatMap((need) =>
    recipes.flatMap((recipe) =>
      findingsFor(recipe, need, nameOf(need.who)).map((finding) => ({
        ...{ needId: need.id, who: need.who, recipeId: recipe.id },
        ...finding,
      })),
    ),
  );
}

/** Every need this meal breaks, or might. */
export const brokenNeeds = ({ plan, recipes, ...eating }: NeedsInput): BrokenNeed[] =>
  needsBrokenBy(recipesIn(plan, adaptRecipes(recipes, plan.adaptations ?? []).recipes), eating);
