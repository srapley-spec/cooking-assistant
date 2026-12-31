/** What could go in a course of a menu: any recipe that is not on the menu yet. */
import { asWritten, browse, type Course, type Menu, type Recipe } from '@cooking-assistant/core';
import type { Catalogue } from '../catalogue/catalogue.ts';
import settings from '../config/menu-editor.json';
import { inWords } from '../format/words.ts';
import { foundNote } from '../library/library-text.ts';
import { canBeMadeIn, knownAllergens, unsaidText } from '../recipe/allergen-view.ts';
import type { Flag } from '../components/status-flag.tsx';

export interface DishOffer {
  id: string;
  name: string;
  /** What is known about allergens in it. */
  allergens: string;
  canBeMade: Flag[];
}

export interface DishOffers {
  offers: DishOffer[];
  /** Why there are none, or that there are more. */
  note: string | null;
  /** What was found and is on the menu already. */
  alreadyOn: string | null;
  /** What it means that an offer says nothing of an allergen. */
  unsaid: string | undefined;
}

export interface Wanted {
  text: string;
  typeOfMeal: string;
}

/** A course called what a type of meal is called starts with those: puddings, for Puddings. */
export function typeForCourse({ categories }: Catalogue, course: string): string {
  const name = asWritten(categories.typeOfMeal, course);
  return categories.typeOfMeal.includes(name) ? name : '';
}

export const dishLine = (recipe: Recipe, { recipes }: Pick<Catalogue, 'recipes'>): DishOffer => ({
  id: recipe.id,
  name: recipe.name,
  allergens: knownAllergens(recipe, recipes).join(' · '),
  canBeMade: canBeMadeIn(recipe, recipes),
});

export function dishOffers(
  catalogue: Catalogue,
  onMenu: readonly string[],
  wanted: Wanted,
): DishOffers {
  const found = browse(catalogue, wanted).recipes;
  const free = found.filter(({ id }) => !onMenu.includes(id));
  const shown = free.slice(0, settings.dishesOffered);
  const taken = found.filter(({ id }) => onMenu.includes(id)).map(({ name }) => name);
  // Nobody has to be told of every dish on the menu while nothing in particular is looked for.
  const isNarrowed = Boolean(wanted.text.trim()) || Boolean(wanted.typeOfMeal);
  const isWorthSaying = taken.length > 0 && (isNarrowed || free.length === 0);
  return {
    offers: shown.map((recipe) => dishLine(recipe, catalogue)),
    note: free.length === 0 && taken.length > 0 ? null : foundNote(free.length, shown.length),
    alreadyOn: isWorthSaying ? `Already on this menu: ${inWords(taken)}.` : null,
    unsaid: unsaidText(shown, catalogue.recipes),
  };
}

/** What it means that some dishes on the menu say nothing of an allergen. */
export const unsaidOfAllergens = (
  { courses }: Pick<Menu, 'courses'>,
  { recipes }: Catalogue,
): string | undefined =>
  unsaidText(
    courses.flatMap(({ dishes }) => dishes.flatMap((id) => recipes[id] ?? [])),
    recipes,
  );

/** The dishes of a course. One whose recipe is gone is still there, so that it can be taken off. */
export const dishesOnCourse = ({ dishes }: Course, catalogue: Catalogue): DishOffer[] =>
  dishes.map((id) => {
    const recipe = catalogue.recipes[id];
    return recipe
      ? dishLine(recipe, catalogue)
      : { id, name: `${id} (this recipe is missing)`, allergens: '', canBeMade: [] };
  });
