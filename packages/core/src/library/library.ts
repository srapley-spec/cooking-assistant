import { lookup } from '../lookup.ts';
import type { Menu, Recipe, RecipeMap } from '../types.ts';

/** Everything saved, by id. */
export interface Library {
  recipes: RecipeMap;
  menus: Readonly<Record<string, Menu>>;
}

export interface Uses {
  /** Ids of the menus that list it. */
  menus: string[];
  /** Ids of the recipes it is a part of. */
  recipes: string[];
}

const dishIds = (menu: Menu) => menu.courses.flatMap(({ dishes }) => dishes);
const partIds = (recipe: Recipe) => (recipe.parts ?? []).map(({ recipe: id }) => id);

/** Where each recipe is used. Always worked out, never stored. */
export function usedIn({ recipes, menus }: Library): Record<string, Uses> {
  const idsOf = <T extends { id: string }>(all: T[], names: (item: T) => string[], id: string) =>
    all.filter((item) => names(item).includes(id)).map((item) => item.id);
  return Object.fromEntries(
    Object.keys(recipes).map((id) => [
      id,
      {
        menus: idsOf(Object.values(menus), dishIds, id),
        recipes: idsOf(Object.values(recipes), partIds, id),
      },
    ]),
  );
}

/** A part is a recipe another recipe lists. Anything on a menu, or not a part, is a dish. */
export function sortRecipes(library: Library) {
  const uses = usedIn(library);
  const usesOf = ({ id }: Recipe) => lookup(uses, id) ?? { menus: [], recipes: [] };
  const all = Object.values(library.recipes);
  const isPart = (recipe: Recipe) => usesOf(recipe).recipes.length > 0;
  const isOnMenu = (recipe: Recipe) => usesOf(recipe).menus.length > 0;
  return {
    parts: all.filter(isPart),
    dishes: all.filter((recipe) => isOnMenu(recipe) || !isPart(recipe)),
    looseDishes: all.filter((recipe) => !isOnMenu(recipe) && !isPart(recipe)),
  };
}
