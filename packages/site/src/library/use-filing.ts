/** Where saved recipes are filed, for a card that can change it. */
import {
  filedAs,
  fileUnder,
  filingOf,
  type Categories,
  type Filing,
} from '@cooking-assistant/core';
import { fileRecipe } from '../api/recipes.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import type { Loading } from '../loading/use-loaded.ts';
import { useServices } from '../services.ts';

export interface RecipeFiling {
  categories: Categories;
  of: (id: string) => Filing;
  /** Throws if it could not be saved. */
  save: (id: string, filing: Filing) => Promise<void>;
}

/** The catalogue as it is once a recipe has been filed, new names and all. */
export function withFiling(catalogue: Catalogue, id: string, wanted: Filing): Catalogue {
  const recipe = catalogue.recipes[id];
  if (!recipe) return catalogue;
  const { filing, categories } = fileUnder(catalogue.categories, wanted);
  const recipes = { ...catalogue.recipes, [id]: filedAs(recipe, filing) };
  return { ...catalogue, recipes, categories };
}

/** Changes the catalogue the screen is drawn from, so a list beside the card agrees with it. */
export function useFiling({ state, change }: Loading<Catalogue>): RecipeFiling | null {
  const { api } = useServices();
  if (state.kind !== 'ready') return null;
  const { recipes, categories } = state.value;
  return {
    categories,
    of: (id) => filingOf(recipes[id] ?? {}),
    async save(id, filing) {
      await fileRecipe(api, id, filing);
      change((was) => withFiling(was, id, filing));
    },
  };
}
