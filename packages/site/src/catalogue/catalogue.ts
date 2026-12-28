import type { Categories, CookRecord, Library } from '@cooking-assistant/core';

/** Everything public, written by the build and read by the screens. No sign-in needed. */
export interface Catalogue extends Library {
  v: 1;
  /** Finished cooks, newest first. */
  cooks: CookRecord[];
  categories: Categories;
}

export const CATALOGUE_FILE = 'data/catalogue.json';
