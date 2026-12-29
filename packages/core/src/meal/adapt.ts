import { lookup } from '../lookup.ts';
import { valueAt, withValueAt } from '../paths.ts';
import type { Problem } from '../problem.ts';
import type { Adaptation, Ingredient, Recipe, RecipeMap } from '../types.ts';
import { withoutIngredient } from './without-ingredient.ts';

/** The checks are a person's word about the packets, so no change made for them can give one. */
const FIXED_FIELDS = new Set(['id', 'v', 'source', 'untested', 'checkedFree', 'checkedFoods']);

export interface Adapted {
  recipes: RecipeMap;
  errors: Problem[];
}

/** One value changed. An ingredient that is taken out leaves the steps that used it as well. */
function changed(recipe: Recipe, path: string, value: unknown): Recipe | undefined {
  const [list, item, ...inside] = path.split('/');
  const isIngredient = list === 'ingredients' && item !== undefined && inside.length === 0;
  if (value !== null || !isIngredient) return withValueAt(recipe, path, value);
  const ingredient = valueAt(recipe, path) as Ingredient | undefined;
  return ingredient && withoutIngredient(recipe, ingredient.id);
}

/** The recipes as they are for this meal. The ones passed in are not changed. */
export function adaptRecipes(recipes: RecipeMap, adaptations: readonly Adaptation[]): Adapted {
  const errors: Problem[] = [];
  let adapted = recipes;
  adaptations.forEach(({ recipe: id, path, value }, index) => {
    const where = `adaptations/${index}`;
    const before = lookup(adapted, id);
    const keys = path.split('/');
    const after =
      before && !FIXED_FIELDS.has(keys[0] ?? '') ? changed(before, path, value) : undefined;
    if (!before || after === undefined) {
      errors.push({ path: where, message: `"${path}" in "${id}" cannot be changed` });
      return;
    }
    adapted = { ...adapted, [id]: after };
  });
  return { recipes: adapted, errors };
}

/** Whether an adaptation touched this step, directly or through an ingredient it uses. */
export function isChanged(
  adaptations: readonly Adaptation[],
  recipeId: string,
  step: { id: string; uses?: string[] },
): boolean {
  return adaptations.some(({ recipe, path }) => {
    const [list, item] = path.split('/');
    if (recipe !== recipeId) return false;
    if (list === 'steps') return item === undefined || item === step.id;
    return list === 'ingredients' && (item === undefined || (step.uses ?? []).includes(item));
  });
}
