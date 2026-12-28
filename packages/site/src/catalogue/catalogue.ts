import type { Categories, CookRecord, Menu, RecipeMap } from '@cooking-assistant/core';

/** Every public recipe and menu, written by the build and read by the screens. No sign-in needed. */
export interface Catalogue {
  v: 1;
  recipes: RecipeMap;
  menus: Menu[];
  /** Finished cooks, newest first. */
  cooks: CookRecord[];
  categories: Categories;
}

export const CATALOGUE_FILE = 'data/catalogue.json';
