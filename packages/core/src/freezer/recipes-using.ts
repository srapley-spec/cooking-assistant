/** Which saved recipes use something that is in the freezer. */
import { isSame, names } from '../people/words.ts';
import type { Ingredient, Recipe, RecipeMap } from '../types.ts';
import { FREEZER_KINDS } from './keeping.ts';
import type { FrozenThing } from './types.ts';

export interface Using {
  recipe: Recipe;
  ingredient: Ingredient;
}

/** "Chicken stock" also answers a recipe that only says "stock". */
const lastWord = (name: string): string => name.trim().split(/\s+/).at(-1) ?? name;

/** In order of name. Nothing for a cooked meal, or for something nobody is sure of. */
export function recipesUsing(
  { name, kind, unsure }: Pick<FrozenThing, 'name' | 'kind' | 'unsure'>,
  recipes: RecipeMap,
): Using[] {
  const isMeal = kind !== null && FREEZER_KINDS[kind]?.isMeal === true;
  if (isMeal || unsure) return [];
  const isIt = ({ item }: Ingredient) => names(item, name) || isSame(item, lastWord(name));
  return Object.values(recipes)
    .flatMap((recipe) => {
      const ingredient = recipe.ingredients.find(isIt);
      return ingredient ? [{ recipe, ingredient }] : [];
    })
    .sort((one, other) => one.recipe.name.localeCompare(other.recipe.name));
}
