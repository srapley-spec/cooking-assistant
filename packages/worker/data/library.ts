/** Every confirmed recipe and menu, and the food-safety table, for anything that plans or checks. */
import {
  listsInUse,
  validateCategories,
  type Categories,
  type FoodSafety,
  type Menu,
  type Recipe,
  type RecipeMap,
} from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { copiedFiles, keepCopyFresh, type CopiedFile } from './copy.ts';

export interface Library {
  recipes: RecipeMap;
  menus: Readonly<Record<string, Menu>>;
  foodSafety: FoodSafety | undefined;
  /** The lists recipes are filed under. What is in use, until a person has added to them. */
  categories: Categories;
  /** The file of lists is there but has a mistake in it, so it must not be written over. */
  areCategoriesBroken: boolean;
  /** By recipe id: a commit at which the recipe was as it is now. A plan pins these. */
  commits: Readonly<Record<string, string>>;
}

export const FOOD_SAFETY = 'config/food-safety.json';
export const CATEGORIES = 'config/categories.json';

const parse = (file: CopiedFile): unknown => {
  try {
    return JSON.parse(file.content);
  } catch {
    console.warn('Skipped a file that is not JSON', file.path);
    return undefined;
  }
};

/** By the name of the file, which is the id. */
function inFolder<T>(folder: string, files: CopiedFile[], read: (file: CopiedFile) => T) {
  const entries = files
    .filter(({ path }) => path.startsWith(`${folder}/`))
    .map((file) => [file.path.slice(folder.length + 1, -'.json'.length), read(file)] as const)
    .filter(([, value]) => value !== undefined);
  return Object.fromEntries(entries) as Record<string, NonNullable<T>>;
}

function categoriesIn(files: CopiedFile[], inUse: (Recipe | Menu)[]) {
  const file = files.find(({ path }) => path === CATEGORIES);
  const kept = file && parse(file);
  const isValid = validateCategories(kept).ok;
  return {
    categories: isValid ? (kept as Categories) : listsInUse(inUse),
    areCategoriesBroken: file !== undefined && !isValid,
  };
}

/** The library as it was last copied, with no request to GitHub. */
export async function copiedLibrary(env: Env): Promise<Library> {
  const files = await copiedFiles(env);
  const table = files.find(({ path }) => path === FOOD_SAFETY);
  const recipes = inFolder('recipes', files, parse) as Record<string, Recipe>;
  const menus = inFolder('menus', files, parse) as Record<string, Menu>;
  return {
    recipes,
    menus,
    foodSafety: table && (parse(table) as FoodSafety | undefined),
    ...categoriesIn(files, [...Object.values(recipes), ...Object.values(menus)]),
    commits: inFolder('recipes', files, ({ commit }) => commit),
  };
}

export async function library(env: Env): Promise<Library> {
  await keepCopyFresh(env);
  return copiedLibrary(env);
}
