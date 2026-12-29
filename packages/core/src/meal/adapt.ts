import { lookup } from '../lookup.ts';
import { withValueAt } from '../paths.ts';
import type { Problem } from '../problem.ts';
import type { Adaptation, RecipeMap } from '../types.ts';

const FIXED_FIELDS = new Set(['id', 'v', 'source', 'untested']);

export interface Adapted {
  recipes: RecipeMap;
  errors: Problem[];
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
      before && !FIXED_FIELDS.has(keys[0] ?? '') ? withValueAt(before, path, value) : undefined;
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
