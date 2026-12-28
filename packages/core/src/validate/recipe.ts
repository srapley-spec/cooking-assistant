import schema from '../../../../schemas/recipe.schema.json' with { type: 'json' };
import { lookup } from '../lookup.ts';
import { resolveRecipe } from '../meal/resolve.ts';
import { checked, type Checked, type Problem } from '../problem.ts';
import type { FoodSafety, Recipe, RecipeMap } from '../types.ts';
import { foodSafetyProblems } from './food-safety.ts';
import { partStepsExist, recipeRules } from './recipe-rules.ts';
import { schemaCheck } from './schema.ts';

export interface RecipeContext {
  /** The other recipes. Without them, whether parts exist is not checked. */
  recipes?: RecipeMap | undefined;
  /** Without it, a probe that names a food and has no safe minimum of its own is refused. */
  foodSafety?: FoodSafety | undefined;
}

const fitsSchema = schemaCheck(schema);

function partProblems(recipe: Recipe, others: RecipeMap): Problem[] {
  const recipes = { ...others, [recipe.id]: recipe };
  const resolved = resolveRecipe(recipe.id, recipes);
  const missing = resolved.ok ? [] : resolved.errors.map((error) => ({ ...error, path: 'parts' }));
  return [...missing, ...partStepsExist(recipe, (id) => lookup(recipes, id))];
}

/** Whether a recipe can be stored and planned, and if not, everything that is wrong with it. */
export function validateRecipe(
  json: unknown,
  { recipes, foodSafety }: RecipeContext = {},
): Checked {
  const shape = fitsSchema(json);
  if (shape.length > 0) return checked(shape);
  const recipe = json as Recipe;
  return checked([
    ...recipeRules(recipe),
    ...foodSafetyProblems(recipe, foodSafety),
    ...(recipes ? partProblems(recipe, recipes) : []),
  ]);
}
