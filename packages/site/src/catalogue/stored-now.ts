import { omit, type RecipeMap } from '@cooking-assistant/core';
import { ROUTES, recipePath, withQuery } from '../routes.ts';
import type { Catalogue, StoredNow } from './catalogue.ts';

/** Both were read from the same file, so they are written the same way when nothing has changed. */
const sameAsBuilt = (now: object, built: object | undefined): boolean =>
  built !== undefined && JSON.stringify(now) === JSON.stringify(built);

/** A file saved before the marks were private can still have one, which is not to be relied on. */
const marked = (recipes: RecipeMap, notCooked: readonly string[]): RecipeMap =>
  Object.fromEntries(
    Object.entries(recipes).map(([id, recipe]) => [
      id,
      notCooked.includes(id) ? { ...recipe, untested: true } : omit(recipe, ['untested']),
    ]),
  );

/** The built catalogue with what is stored now laid over it. What is stored now wins. */
export function withStoredNow(built: Catalogue, now: StoredNow): Catalogue {
  const recipes = { ...built.recipes, ...now.recipes };
  return {
    ...built,
    recipes: now.notCooked ? marked(recipes, now.notCooked) : recipes,
    knowsCooked: now.notCooked !== undefined,
    ...(now.photos && { photos: now.photos }),
    menus: { ...built.menus, ...now.menus },
    categories: now.categories ?? built.categories,
    unbuilt: Object.entries(now.recipes)
      .filter(([id, recipe]) => !sameAsBuilt(recipe, built.recipes[id]))
      .map(([id]) => id),
  };
}

/** A recipe with no page of its own yet opens inside Recipes. */
export const openInRecipes = (id: string): string => withQuery(ROUTES.recipes, { open: id });

/** Where a recipe opens: its own page, or inside Recipes until the site is next built. */
export const recipeLinks =
  ({ unbuilt = [] }: Pick<Catalogue, 'unbuilt'>) =>
  (id: string): string =>
    unbuilt.includes(id) ? openInRecipes(id) : recipePath(id);

export const isUnbuilt = ({ unbuilt = [] }: Pick<Catalogue, 'unbuilt'>, id: string | undefined) =>
  id !== undefined && unbuilt.includes(id);
