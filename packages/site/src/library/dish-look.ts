/** What to draw for a dish wherever it is shown: the household's photo of it, a picture found, or a coloured tile. */
import type { Recipe, StoredPhoto } from '@cooking-assistant/core';
import type { Catalogue, FoundPicture } from '../catalogue/catalogue.ts';
import settings from '../config/recipes.json';

export interface DishLook {
  photo: StoredPhoto | null;
  /** Somebody else's picture of such a dish. The household's own photo is shown before it. */
  found: FoundPicture | null;
  /** Which of the tile's colours, from 1. Null for a dish filed under no type of meal. */
  tone: number | null;
  /** The type of meal that colour stands for, to write on a tab. Null with no colour. */
  meal: string | null;
}

type Filed = Pick<Recipe, 'typeOfMeal'>;

/** One colour for each type of meal, in the order of the list, and round again after the last. */
export function filedAs(
  { categories }: Pick<Catalogue, 'categories'>,
  { typeOfMeal }: Filed,
): Pick<DishLook, 'tone' | 'meal'> {
  const at = categories.typeOfMeal.findIndex((name) => name === typeOfMeal?.[0]);
  if (at < 0) return { tone: null, meal: null };
  return { tone: (at % settings.dishTones) + 1, meal: categories.typeOfMeal[at] ?? null };
}

/** The newest photo is the dish's picture. */
export const lookOf = (
  catalogue: Pick<Catalogue, 'categories' | 'found' | 'photos'>,
  recipe: Filed & Pick<Recipe, 'id'>,
): DishLook => ({
  photo: catalogue.photos?.[recipe.id]?.[0] ?? null,
  found: catalogue.found?.[recipe.id] ?? null,
  ...filedAs(catalogue, recipe),
});
