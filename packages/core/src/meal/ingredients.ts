import { lookup } from '../lookup.ts';
import type { Failed } from '../problem.ts';
import type { Plan, RecipeMap } from '../types.ts';
import type { ServedRecipe } from './eaters.ts';
import type { Notice } from './notices.ts';
import {
  prepareMeal,
  uncheckedMeal,
  type Meal,
  type MealOptions,
  type PreparedMeal,
} from './meal.ts';
import { flatten } from './resolve.ts';
import { scaleIngredients, type ScaledIngredient } from './scale.ts';

export type { ScaledIngredient } from './scale.ts';

export interface PlannedIngredient extends ScaledIngredient {
  /** The dish it is for, when the recipe is a part of one. */
  dishId: string;
}

export type IngredientsResult =
  | {
      ok: true;
      ingredients: PlannedIngredient[];
      /** What to know about the plan, its amounts included. */
      notices: Notice[];
    }
  | Failed;

/** What one recipe in a dish needs at this meal. */
export const scaledFor = (
  { recipe, makes }: Pick<ServedRecipe, 'recipe' | 'makes'>,
  { selections }: Pick<Meal, 'selections'>,
): ScaledIngredient[] =>
  scaleIngredients({
    ...{ recipe, makes },
    selection: lookup(selections, recipe.id) ?? {},
  });

const ingredientsOf = (meal: Meal) =>
  meal.dishes.flatMap(({ resolved }) =>
    flatten(resolved).flatMap((served) =>
      scaledFor(served, meal).map((ingredient) => ({
        ...ingredient,
        dishId: resolved.recipe.id,
      })),
    ),
  );

const resultFrom = (prepared: PreparedMeal): IngredientsResult => {
  if (!prepared.ok) return prepared;
  const { meal } = prepared;
  return { ok: true, ingredients: ingredientsOf(meal), notices: meal.notices };
};

/**
 * The same amounts for a screen to show while they are being chosen. It does not say that the meal
 * can be cooked: `planIngredients` with the food-safety table does.
 */
export const previewIngredients = (plan: Plan, recipes: RecipeMap): IngredientsResult =>
  resultFrom(uncheckedMeal(plan, recipes));

/** Everything the meal needs, dish by dish, scaled to the people eating. */
export function planIngredients(
  plan: Plan,
  recipes: RecipeMap,
  options: MealOptions = {},
): IngredientsResult {
  return resultFrom(prepareMeal(plan, recipes, options));
}
