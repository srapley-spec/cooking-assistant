import { lookup } from '../lookup.ts';
import type { Failed } from '../problem.ts';
import type { Plan, RecipeMap } from '../types.ts';
import type { ServedRecipe } from './eaters.ts';
import { prepareMeal, type Meal, type MealOptions } from './meal.ts';
import { asWritten } from './notices.ts';
import { flatten } from './resolve.ts';
import { scaleIngredients, type ScaledIngredient } from './scale.ts';

export type { ScaledIngredient } from './scale.ts';

export interface PlannedIngredient extends ScaledIngredient {
  /** The dish it is for, when the recipe is a part of one. */
  dishId: string;
}

export type IngredientsResult = { ok: true; ingredients: PlannedIngredient[] } | Failed;

/** What one recipe in a dish needs at this meal. */
export const scaledFor = (
  { recipe, headCount }: Pick<ServedRecipe, 'recipe' | 'headCount'>,
  { selections }: Pick<Meal, 'selections'>,
  written: RecipeMap,
): ScaledIngredient[] =>
  scaleIngredients({
    written: asWritten(recipe, written),
    adapted: recipe,
    headCount,
    selection: lookup(selections, recipe.id) ?? {},
  });

const ingredientsOf = (meal: Meal, written: RecipeMap) =>
  meal.dishes.flatMap(({ resolved }) =>
    flatten(resolved).flatMap((served) =>
      scaledFor(served, meal, written).map((ingredient) => ({
        ...ingredient,
        dishId: resolved.recipe.id,
      })),
    ),
  );

/** Everything the meal needs, dish by dish, scaled to the people eating. */
export function planIngredients(
  plan: Plan,
  recipes: RecipeMap,
  options: MealOptions = {},
): IngredientsResult {
  const prepared = prepareMeal(plan, recipes, options);
  return prepared.ok ? { ok: true, ingredients: ingredientsOf(prepared.meal, recipes) } : prepared;
}
