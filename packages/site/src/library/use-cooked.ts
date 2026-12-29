/** Whether a recipe has been cooked, for a card that shows it and can change it. */
import { flatten, isCooked, omit, resolveRecipe, type Recipe } from '@cooking-assistant/core';
import { markCooked, markNotCooked } from '../api/recipes.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import type { Loading } from '../loading/use-loaded.ts';
import { useServices } from '../services.ts';

/** `cooked` and `notCooked` throw if they could not be saved. */
export interface RecipeCooked {
  isCooked: (id: string) => boolean;
  /** Answers what had not been cooked until now: the recipe, and any of its parts. */
  cooked: (id: string) => Promise<string[]>;
  /** Puts the mark back on these, which are the recipe and any of its parts. */
  notCooked: (id: string, recipes: string[]) => Promise<void>;
}

/** What cooking a dish marks: everything in it that nobody has cooked. */
export function uncookedIn({ recipes }: Pick<Catalogue, 'recipes'>, id: string): string[] {
  const resolution = resolveRecipe(id, recipes);
  const inside = resolution.ok ? flatten(resolution.resolved).map(({ recipe }) => recipe) : [];
  return [...new Set(inside.filter((recipe) => !isCooked(recipe)).map((recipe) => recipe.id))];
}

export function withCooked(catalogue: Catalogue, ids: string[], cooked: boolean): Catalogue {
  const marked = (recipe: Recipe): Recipe =>
    cooked ? omit(recipe, ['untested']) : { ...recipe, untested: true };
  const changed = ids.flatMap((id) => {
    const recipe = catalogue.recipes[id];
    return recipe ? [[id, marked(recipe)] as const] : [];
  });
  return { ...catalogue, recipes: { ...catalogue.recipes, ...Object.fromEntries(changed) } };
}

/** Null until it is known which are cooked, and for good on a device that is not signed in. */
export function useCooked({ state, change }: Loading<Catalogue>): RecipeCooked | null {
  const { api } = useServices();
  if (state.kind !== 'ready' || !state.value.knowsCooked) return null;
  const catalogue = state.value;
  return {
    isCooked(id) {
      const recipe = catalogue.recipes[id];
      return !recipe || isCooked(recipe);
    },
    async cooked(id) {
      const ids = uncookedIn(catalogue, id);
      await markCooked(api, id);
      change((was) => withCooked(was, ids, true));
      return ids;
    },
    async notCooked(id, recipes) {
      await markNotCooked(api, id, recipes);
      change((was) => withCooked(was, recipes, false));
    },
  };
}
