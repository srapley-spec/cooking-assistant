import { flatten, resolveRecipe } from '../meal/resolve.ts';
import type { Plan, Recipe, RecipeMap } from '../types.ts';

/** Every recipe in the meal once. A dish that cannot be worked out is left to the plan's checks. */
export function recipesIn({ courses }: Plan, recipes: RecipeMap): Recipe[] {
  const found = courses
    .flatMap(({ dishes }) => dishes)
    .flatMap((id) => {
      const resolution = resolveRecipe(id, recipes);
      return resolution.ok ? flatten(resolution.resolved).map(({ recipe }) => recipe) : [];
    });
  return [...new Map(found.map((recipe) => [recipe.id, recipe])).values()];
}
