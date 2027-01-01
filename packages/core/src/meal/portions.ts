/** How much of a recipe is made, which is not always as much as is wanted. */
import type { Recipe } from '../types.ts';
import { hasFixedAmounts } from './fixed-amounts.ts';
import { flatten, type ResolvedRecipe } from './resolve.ts';

export const batchesIn = (recipe: Recipe): number | undefined =>
  recipe.steps.find(({ repeat }) => repeat)?.repeat?.times;

/** How many batches are made, as a multiple of how many the recipe was written for. */
const batchFactor = (written: Recipe, adapted: Recipe) =>
  (batchesIn(adapted) ?? 1) / (batchesIn(written) ?? 1);

/**
 * How many portions are made when this many are wanted. As many, except that a recipe made in
 * batches makes what its batches make, and one with fixed amounts what it was written for: changing
 * that is a person's decision.
 */
export function portionsMade(
  written: Recipe,
  { recipe, parts }: ResolvedRecipe,
  wanted: number,
): number {
  const inside = parts.flatMap(flatten).map((part) => part.recipe);
  if (batchesIn(written) === undefined && !hasFixedAmounts(recipe, inside)) return wanted;
  return recipe.serves * batchFactor(written, recipe);
}
