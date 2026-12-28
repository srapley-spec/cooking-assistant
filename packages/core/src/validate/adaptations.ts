import { lookup } from '../lookup.ts';
import { adaptRecipes } from '../meal/adapt.ts';
import { losesSafety } from '../meal/safety.ts';
import { under, type Problem } from '../problem.ts';
import type { Plan } from '../types.ts';
import { validateRecipe, type RecipeContext } from './recipe.ts';

/** Every recipe a plan changes is still a valid recipe, and no less safe than it was written. */
export function adaptationProblems(plan: Plan, { recipes, foodSafety }: RecipeContext): Problem[] {
  if (!recipes) return [];
  const { recipes: adapted, errors } = adaptRecipes(recipes, plan.adaptations ?? []);
  if (errors.length > 0) return errors;
  return Object.keys(adapted).flatMap((id) => {
    const before = lookup(recipes, id);
    const after = lookup(adapted, id);
    if (!before || !after || before === after) return [];
    const { errors: invalid } = validateRecipe(after, { recipes: adapted, foodSafety });
    const problems = invalid.length > 0 ? invalid : losesSafety(before, after);
    return under(`recipes/${id}`, problems);
  });
}
