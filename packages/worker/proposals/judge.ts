/** Whether a change to a recipe may be proposed or accepted, for one meal or for good. */
import {
  adaptRecipes,
  brokenNeeds,
  buildTimeline,
  checksStillTrueIn,
  genericKitchen,
  goAheadOfChecks,
  losesSafety,
  recipesIn,
  valueAt,
  wayProblems,
  type BrokenNeed,
  type Household,
  type Plan,
  type Problem,
  type Recipe,
  type RecipeMap,
  type SavedPlan,
  type Step,
} from '@cooking-assistant/core';
import { recipeProblems } from '../data/documents.ts';
import type { Library } from '../data/library.ts';
import { whoCounts } from '../meals/eating.ts';
import { describeChange } from './describe.ts';
import type { Shown, ValueChange } from './types.ts';

/** The change can be made, and how it reads; or everything that is wrong with it. */
export type Judgement =
  | {
      ok: true;
      /** The value now, as text, to notice later that it has changed. */
      was: string;
      shown: Shown;
      after: Recipe;
    }
  | { ok: false; errors: Problem[] };

export interface Table {
  saved: SavedPlan;
  household: Household | null;
}

export const asText = (value: unknown): string => JSON.stringify(value ?? null);

const lowered = (list: string[] | undefined) => (list ?? []).map((entry) => entry.toLowerCase());

/**
 * What a recipe says it contains, and which diets it suits, decide whether a need is met. So an
 * assistant may add a warning, but only a person may take one away.
 */
function hiddenWarnings(before: Recipe, after: Recipe): Problem[] {
  const contains = lowered(after.contains);
  const diet = lowered(before.diet);
  const isSilenced =
    (before.contains !== undefined && after.contains === undefined) ||
    lowered(before.contains).some((entry) => !contains.includes(entry)) ||
    (before.contains === undefined && after.contains !== undefined);
  const isPromised = lowered(after.diet).some((entry) => !diet.includes(entry));
  const problem = (path: string) => ({
    path,
    message: 'only a person can change what a recipe declares, in the recipe itself',
  });
  return [...(isSilenced ? [problem('contains')] : []), ...(isPromised ? [problem('diet')] : [])];
}

/** A person may put a step ahead of a temperature check in a recipe. An assistant may not. */
const skipsChecks = (before: Recipe, after: Recipe): Problem[] =>
  goAheadOfChecks(before, after).map(({ step }) => ({
    path: `steps/${step.id}`,
    message: 'would no longer wait for a temperature check',
  }));

/**
 * That a step sears food is a promise that the food is safe, so an assistant may neither make it
 * nor change how it is kept: the words, the time, the heat. It may only move the step.
 */
function changesSearing(before: Recipe, after: Recipe): Problem[] {
  const allButOrder = (step: Step | undefined) => JSON.stringify({ ...step, after: undefined });
  return after.steps.flatMap((step) => {
    const was = before.steps.find(({ id }) => id === step.id);
    if (!step.sears && !was?.sears) return [];
    if (allButOrder(was) === allButOrder(step)) return [];
    const message = 'only a person can change how food is seared, in the recipe itself';
    return [{ path: `steps/${step.id}`, message }];
  });
}

/** Makes the change to one recipe, and stops at the first kind of thing that is wrong with it. */
function judge(
  change: ValueChange,
  recipes: RecipeMap,
  problemsWith: (after: Recipe) => Problem[],
): Judgement {
  const { path, recipe, value } = change;
  const { recipes: adapted, errors } = adaptRecipes(recipes, [{ ...change, reason: '' }]);
  const before = recipes[recipe];
  const after = adapted[recipe];
  const refuse = (message: string): Judgement => ({ ok: false, errors: [{ path, message }] });
  if (errors.length > 0 || !before || !after) {
    return refuse('there is nothing here that can be changed');
  }
  const was = asText(valueAt(before, path));
  if (was === asText(value)) return refuse('it is so already');
  const unsafe = [
    ...losesSafety(before, after),
    ...skipsChecks(before, after),
    ...changesSearing(before, after),
    ...hiddenWarnings(before, after),
  ];
  const problems = unsafe.length > 0 ? unsafe : problemsWith(after);
  if (problems.length > 0) return { ok: false, errors: problems };
  const shown = describeChange(change, before, after);
  if (shown.before === shown.after)
    return refuse('it would read as no change to whoever confirms it');
  return { ok: true, was, after, shown };
}

/** A change to the recipe itself, for good. */
export const judgeRecipeChange = (change: ValueChange, library: Library): Judgement =>
  judge(change, library.recipes, (recipe) => {
    const problems = recipeProblems([{ at: '', recipe }], library);
    // Asked only of what sets it: another change may come first and leave it behind for a moment.
    const isWay = change.path.split('/')[0] === 'canBeMadeFree';
    return problems.length === 0 && isWay ? wayProblems(recipe) : problems;
  });

/**
 * Judges changes to recipes that are to be made together, in order: each against the recipes as the
 * ones before it leave them, so that a step can use an ingredient the change before it put in.
 */
export function inTurn(library: Library): (change: ValueChange) => Judgement {
  let now = library;
  return (change) => {
    const judged = judgeRecipeChange(change, now);
    if (judged.ok) now = { ...now, recipes: { ...now.recipes, [judged.after.id]: judged.after } };
    return judged;
  };
}

export const recipesForMeal = ({ adaptations = [] }: Plan, recipes: RecipeMap): RecipeMap =>
  checksStillTrueIn(recipes, adaptRecipes(recipes, adaptations).recipes);

export const withAdaptation = (plan: Plan, change: ValueChange, reason: string): Plan => ({
  ...plan,
  adaptations: [
    ...(plan.adaptations ?? []),
    { recipe: change.recipe, path: change.path, value: change.value, reason },
  ],
});

const keyOf = ({ needId, recipeId, kind, term }: BrokenNeed) =>
  [needId, recipeId, kind, term].join('\n');

/**
 * Needs the change would break that were met before. The words never say whose they are. That a
 * new ingredient has yet to be checked is not refused: the plan asks a person to check it.
 */
function newlyBroken(before: Plan, after: Plan, { recipes }: Library, table: Table): Problem[] {
  const { household } = table;
  if (!household) return [];
  const coming = whoCounts(household, table.saved.coming);
  const broken = (plan: Plan) => brokenNeeds({ plan, recipes, household, coming });
  const already = new Set(broken(before).map(keyOf));
  const eaten = new Set(recipesIn(before, recipesForMeal(before, recipes)).map(({ id }) => id));
  const isToCheck = ({ kind, recipeId }: BrokenNeed) =>
    kind === 'not-recorded' && eaten.has(recipeId);
  return broken(after)
    .filter((need) => !already.has(keyOf(need)) && !isToCheck(need))
    .map(({ recipeId, term }) => ({
      path: `recipes/${recipeId}`,
      message: `it would no longer suit somebody who is eating: ${term}`,
    }));
}

/** A change for one meal only. The recipe itself stays as it is. */
export function judgeMealChange(change: ValueChange, library: Library, table: Table): Judgement {
  const { plan } = table.saved;
  const { recipes, foodSafety } = library;
  return judge(change, recipesForMeal(plan, recipes), () => {
    const after = withAdaptation(plan, change, 'Proposed');
    const timeline = buildTimeline(after, recipes, genericKitchen, { foodSafety });
    return timeline.ok ? newlyBroken(plan, after, library, table) : timeline.errors;
  });
}
