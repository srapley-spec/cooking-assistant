/** What an assistant is told about allergens when it reads a recipe out or answers about it. */
import { omit } from '../lookup.ts';
import type { Recipe, RecipeMap } from '../types.ts';
import { allergenInDish, ALLERGENS, otherDiets, type DishFinding } from './allergens.ts';
import { withoutChecks } from './checks.ts';
import { sayDishWay, wayInDish } from './ways.ts';

export interface AllergenAnswer extends DishFinding {
  id: string;
  name: string;
  /** How it could be made without it. As written it still has it. */
  canBeMadeWithout?: string[];
}

/**
 * A recipe as an assistant may read it out: what is known of each allergen in the whole dish, in
 * place of the claims it was written with, so that nobody is told more than the screen says.
 */
export function forReadingOut(recipe: Recipe, recipes: RecipeMap) {
  const allergens = ALLERGENS.map((allergen): AllergenAnswer => {
    const way = wayInDish(recipe, recipes, allergen);
    return {
      ...{ id: allergen.id, name: allergen.name },
      ...allergenInDish(recipe, recipes, allergen),
      ...(way && { canBeMadeWithout: sayDishWay(recipe, way) }),
    };
  });
  return {
    ...omit(withoutChecks(recipe), ['canBeMadeFree']),
    ...(recipe.diet && { diet: otherDiets(recipe) }),
    allergens,
  };
}
