/** Every confirmed recipe and menu, and the food-safety table, for anything that plans or checks. */
import type { FoodSafety, Menu, Recipe, RecipeMap } from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { copiedFiles, keepCopyFresh, type CopiedFile } from './copy.ts';

export interface Library {
  recipes: RecipeMap;
  menus: Readonly<Record<string, Menu>>;
  foodSafety: FoodSafety | undefined;
  /** By recipe id: a commit at which the recipe was as it is now. A plan pins these. */
  commits: Readonly<Record<string, string>>;
}

export const FOOD_SAFETY = 'config/food-safety.json';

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

/** The library as it was last copied, with no request to GitHub. */
export async function copiedLibrary(env: Env): Promise<Library> {
  const files = await copiedFiles(env);
  const table = files.find(({ path }) => path === FOOD_SAFETY);
  return {
    recipes: inFolder('recipes', files, parse) as Record<string, Recipe>,
    menus: inFolder('menus', files, parse) as Record<string, Menu>,
    foodSafety: table && (parse(table) as FoodSafety | undefined),
    commits: inFolder('recipes', files, ({ commit }) => commit),
  };
}

export async function library(env: Env): Promise<Library> {
  await keepCopyFresh(env);
  return copiedLibrary(env);
}
