/** Which saved recipes use something that is in the freezer. */
import { says } from '../people/words.ts';
import type { Ingredient, Recipe, RecipeMap } from '../types.ts';
import { FREEZER_KINDS } from './keeping.ts';
import type { FrozenThing } from './types.ts';

export interface Using {
  recipe: Recipe;
  ingredient: Ingredient;
}

type Named = Pick<FrozenThing, 'name' | 'kind' | 'unsure'>;

/** Something to cook with: not a meal already, and not something nobody is sure of. */
export const isCooking = ({ kind, unsure }: Named): boolean =>
  !unsure && !(kind !== null && FREEZER_KINDS[kind]?.isMeal);

/** Whether an ingredient says the whole name: "stock" could be any stock, and "ice cream" is not cream. */
export const isNamedBy = (item: string, { name }: Named): boolean => says(item, name);

/**
 * In order of name. Nothing for a cooked meal, or for something nobody is sure of.
 */
export function recipesUsing(thing: Named, recipes: RecipeMap): Using[] {
  if (!isCooking(thing)) return [];
  return Object.values(recipes)
    .flatMap((recipe) => {
      const ingredient = recipe.ingredients.find(({ item }) => isNamedBy(item, thing));
      return ingredient ? [{ recipe, ingredient }] : [];
    })
    .sort((one, other) => one.recipe.name.localeCompare(other.recipe.name));
}
