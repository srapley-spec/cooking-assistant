import type {
  Categories,
  CookRecord,
  DishPhotos,
  Library,
  PictureCredit,
} from '@cooking-assistant/core';

/** A freely licensed picture that somebody else took, and who. */
export interface FoundPicture extends Omit<PictureCredit, 'recipe'> {
  url: string;
  small: string;
  /** The licence itself. There is none for what is in the public domain. */
  licenceUrl?: string;
}

/** Everything public, written by the build and read by the screens. No sign-in needed. */
export interface Catalogue extends Library {
  v: 1;
  /** Finished cooks, newest first. */
  cooks: CookRecord[];
  categories: Categories;
  /** By recipe, for the dishes that have one. Shown until the household has its own photo. */
  found?: Readonly<Record<string, FoundPicture>>;
  /**
   * Recipes saved or changed since the site was built. They are in every list as they are now, but
   * their own pages are missing or out of date.
   */
  unbuilt?: readonly string[];
  /**
   * Whether each recipe's `untested` says that nobody here has cooked it. That is private, so it is
   * known only on a device that is signed in, once the Worker has answered.
   */
  knowsCooked?: boolean;
  /** The household's photos, which are private, so known only where the cooked marks are. */
  photos?: DishPhotos;
}

/** What the Worker holds now: the same recipes and menus, with anything saved since the build. */
export type StoredNow = Pick<Library, 'recipes' | 'menus'> & {
  categories?: Categories;
  /** The ids of the recipes nobody here has cooked yet. */
  notCooked?: readonly string[];
  photos?: DishPhotos;
};

export const CATALOGUE_FILE = 'data/catalogue.json';
