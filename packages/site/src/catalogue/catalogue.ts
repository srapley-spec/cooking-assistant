import type { Menu, RecipeMap } from '@cooking-assistant/core';

/** Every public recipe and menu, written by the build and read by the screens. No sign-in needed. */
export interface Catalogue {
  v: 1;
  recipes: RecipeMap;
  menus: Menu[];
}

export const CATALOGUE_FILE = 'data/catalogue.json';
