/** Which saved recipes use something that is in the freezer. */
import { says } from '../people/words.ts';
import type { Ingredient, Recipe, RecipeMap } from '../types.ts';
import { FREEZER_KINDS } from './keeping.ts';
import type { FrozenThing } from './types.ts';

export interface Using {
  recipe: Recipe;
  ingredient: Ingredient;
}

/**
 * In order of name. A recipe has to say the whole name: "stock" could be any stock, and "ice cream"
 * is not cream. Nothing for a cooked meal, or for something nobody is sure of.
 */
export function recipesUsing(
  { name, kind, unsure }: Pick<FrozenThing, 'name' | 'kind' | 'unsure'>,
  recipes: RecipeMap,
): Using[] {
  const isMeal = kind !== null && FREEZER_KINDS[kind]?.isMeal === true;
  if (isMeal || unsure) return [];
  return Object.values(recipes)
    .flatMap((recipe) => {
      const ingredient = recipe.ingredients.find(({ item }) => says(item, name));
      return ingredient ? [{ recipe, ingredient }] : [];
    })
    .sort((one, other) => one.recipe.name.localeCompare(other.recipe.name));
}
