/** What Recipes is showing, as cards to go through one at a time. */
import type { Recipe } from '@cooking-assistant/core';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { recipeLinks } from '../catalogue/stored-now.ts';
import settings from '../config/recipes.json';
import { toRecipeView, type RecipeViewModel } from '../recipe/recipe-view-model.ts';

export interface CardSlide {
  id: string;
  name: string;
  /** Worked out only for the card being looked at and those next to it. */
  recipe: RecipeViewModel | null;
}

export interface CardsView {
  slides: CardSlide[];
  /** Where the card being looked at is among them. */
  current: number;
}

/** The recipes found, with the one being looked at put back where it was if it is no longer among them. */
function withHeld(found: Recipe[], held: Recipe | undefined, before: readonly string[]): Recipe[] {
  const was = held ? before.indexOf(held.id) : -1;
  if (!held || was < 0 || found.includes(held)) return found;
  return [...found.slice(0, was), held, ...found.slice(was)];
}

interface CardsAsked {
  openId: string | undefined;
  before: readonly string[] | undefined;
}

/** Every recipe the list holds, once each, as cards. A recipe on two menus is one card. */
export function cardsOf(
  inOrder: Recipe[],
  { openId, before = [] }: CardsAsked,
  catalogue: Catalogue,
) {
  const { recipes } = catalogue;
  const links = recipeLinks(catalogue);
  const held = openId === undefined ? undefined : recipes[openId];
  const each = withHeld([...new Set(inOrder)], held, before);
  const current = Math.max(
    0,
    each.findIndex(({ id }) => id === openId),
  );
  const isNear = (at: number) => Math.abs(at - current) <= settings.cardsDrawnEachSide;
  const slides = each.map((recipe, at) => ({
    id: recipe.id,
    name: recipe.name,
    recipe: isNear(at) ? toRecipeView(recipe, recipes, links) : null,
  }));
  return { slides, current };
}
