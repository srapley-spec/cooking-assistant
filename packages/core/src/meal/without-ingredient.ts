import type { Recipe } from '../types.ts';

/** Steps stop using it too, because a step cannot use something that is not there. */
export const withoutIngredient = (recipe: Recipe, id: string): Recipe => ({
  ...recipe,
  ingredients: recipe.ingredients.filter((one) => one.id !== id),
  steps: recipe.steps.map((step) =>
    step.uses ? { ...step, uses: step.uses.filter((used) => used !== id) } : step,
  ),
});
