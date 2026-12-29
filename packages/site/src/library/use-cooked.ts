/** Saying that a made-up recipe has been cooked, for a card that shows whether it has. */
import { flatten, omit, resolveRecipe } from '@cooking-assistant/core';
import { markCooked } from '../api/recipes.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import type { Loading } from '../loading/use-loaded.ts';
import { useServices } from '../services.ts';

export interface RecipeCooked {
  /** True while nobody has cooked a recipe the assistant made up. */
  isUntested: (id: string) => boolean;
  /** Throws if it could not be saved. */
  cooked: (id: string) => Promise<void>;
}

/** The catalogue as it is once a dish has been cooked, and so everything in it. */
export function withCooked(catalogue: Catalogue, id: string): Catalogue {
  const resolution = resolveRecipe(id, catalogue.recipes);
  const eaten = resolution.ok ? flatten(resolution.resolved).map(({ recipe }) => recipe) : [];
  const cooked = eaten.map((recipe) => [recipe.id, omit(recipe, ['untested'])] as const);
  return { ...catalogue, recipes: { ...catalogue.recipes, ...Object.fromEntries(cooked) } };
}

export function useCooked({ state, change }: Loading<Catalogue>): RecipeCooked | null {
  const { api } = useServices();
  if (state.kind !== 'ready') return null;
  const { recipes } = state.value;
  return {
    isUntested: (id) => recipes[id]?.untested === true,
    async cooked(id) {
      await markCooked(api, id);
      change((was) => withCooked(was, id));
    },
  };
}
