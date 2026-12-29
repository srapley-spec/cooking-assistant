import { isCooked, type Recipe } from '@cooking-assistant/core';
import type { Catalogue } from '../catalogue/catalogue.ts';

/** Whether anybody here has cooked it, or undefined where that is not known and must not be said. */
export const cookedHere = (
  { knowsCooked }: Pick<Catalogue, 'knowsCooked'>,
  recipe: Recipe,
): boolean | undefined => (knowsCooked ? isCooked(recipe) : undefined);
