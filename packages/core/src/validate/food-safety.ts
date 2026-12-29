import { lookup } from '../lookup.ts';
import { isSearedBefore } from '../meal/searing.ts';
import type { Problem } from '../problem.ts';
import type { FoodSafety, Probe, Recipe, Step } from '../types.ts';

interface Checked {
  recipe: Recipe;
  step: Step;
  table: FoodSafety | undefined;
}

function probeProblem({ food, target, safeMinimum }: Probe, { recipe, step, table }: Checked) {
  if (food === undefined) return undefined;
  if (!table) {
    return safeMinimum === undefined
      ? `the safe minimum for "${food}" could not be checked: no food-safety table was given`
      : undefined;
  }
  const known = lookup(table.foods, food);
  if (!known) return `"${food}" is not in the food-safety table`;
  if (known.minimum === undefined) {
    return isSearedBefore(recipe, step, food)
      ? undefined
      : `"${food}" must be seared all over first, by a step of this recipe that says it sears it`;
  }
  const lowest = Math.min(target ?? Infinity, safeMinimum ?? Infinity);
  return lowest < known.minimum
    ? `${lowest} is below the safe minimum of ${known.minimum} for "${food}"`
    : undefined;
}

/**
 * A probe that names its food is held to that food's rule: a minimum, or searing first. Not being
 * able to check is a problem.
 */
export const foodSafetyProblems = (recipe: Recipe, table: FoodSafety | undefined): Problem[] =>
  recipe.steps.flatMap((step, at) =>
    (step.probes ?? []).flatMap((probe, index) => {
      const message = probeProblem(probe, { recipe, step, table });
      return message ? [{ path: `steps/${at}/probes/${index}`, message }] : [];
    }),
  );
