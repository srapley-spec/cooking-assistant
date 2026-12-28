import { lookup } from '../lookup.ts';
import type { Problem } from '../problem.ts';
import type { FoodSafety, Probe, Recipe } from '../types.ts';

function probeProblem({ food, target, safeMinimum }: Probe, table: FoodSafety | undefined) {
  if (food === undefined) return undefined;
  if (!table) {
    return safeMinimum === undefined
      ? `the safe minimum for "${food}" could not be checked: no food-safety table was given`
      : undefined;
  }
  const known = lookup(table.foods, food);
  if (!known) return `"${food}" is not in the food-safety table`;
  const lowest = Math.min(target ?? Infinity, safeMinimum ?? Infinity);
  return lowest < known.minimum
    ? `${lowest} is below the safe minimum of ${known.minimum} for "${food}"`
    : undefined;
}

/** A probe that names its food is held to that food's minimum. Not being able to check is a problem. */
export const foodSafetyProblems = (recipe: Recipe, table: FoodSafety | undefined): Problem[] =>
  recipe.steps.flatMap(({ probes = [] }, step) =>
    probes.flatMap((probe, index) => {
      const message = probeProblem(probe, table);
      return message ? [{ path: `steps/${step}/probes/${index}`, message }] : [];
    }),
  );
