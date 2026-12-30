/** What to draw for a dish wherever it is shown: the household's photo of it, or a coloured tile. */
import type { Recipe, StoredPhoto } from '@cooking-assistant/core';
import type { Catalogue } from '../catalogue/catalogue.ts';
import settings from '../config/recipes.json';

export interface DishLook {
  photo: StoredPhoto | null;
  /** Which of the tile's colours, from 1. Null for a dish filed under no type of meal. */
  tone: number | null;
}

type Filed = Pick<Recipe, 'typeOfMeal'>;

/** One colour for each type of meal, in the order of the list, and round again after the last. */
export function toneOf({ categories }: Pick<Catalogue, 'categories'>, { typeOfMeal }: Filed) {
  const at = categories.typeOfMeal.findIndex((name) => name === typeOfMeal?.[0]);
  return at < 0 ? null : (at % settings.dishTones) + 1;
}

/** The newest photo is the dish's picture. */
export const lookOf = (
  catalogue: Pick<Catalogue, 'categories' | 'photos'>,
  recipe: Filed & Pick<Recipe, 'id'>,
): DishLook => ({
  photo: catalogue.photos?.[recipe.id]?.[0] ?? null,
  tone: toneOf(catalogue, recipe),
});
