import type { Categories, CookRecord, Library } from '@cooking-assistant/core';

/** Everything public, written by the build and read by the screens. No sign-in needed. */
export interface Catalogue extends Library {
  v: 1;
  /** Finished cooks, newest first. */
  cooks: CookRecord[];
  categories: Categories;
  /**
   * Recipes saved or changed since the site was built. They are in every list as they are now, but
   * their own pages are missing or out of date.
   */
  unbuilt?: readonly string[];
}

/** What the Worker holds now: the same recipes and menus, with anything saved since the build. */
export type StoredNow = Pick<Library, 'recipes' | 'menus'> & { categories?: Categories };

export const CATALOGUE_FILE = 'data/catalogue.json';
