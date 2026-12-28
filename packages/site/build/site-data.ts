/** Reads the recipes and menus the site is built from: the data repository, or invented examples. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Catalogue } from '../src/catalogue/catalogue.ts';

const readFolder = (folder: string): unknown[] =>
  existsSync(folder)
    ? readdirSync(folder)
        .filter((file) => file.endsWith('.json'))
        .sort()
        .map((file): unknown => JSON.parse(readFileSync(join(folder, file), 'utf8')))
    : [];

/** The data has passed its schemas before it gets here, so it is trusted to have their shapes. */
export function readSiteData(folder: string): Catalogue {
  const recipes = readFolder(join(folder, 'recipes')) as Catalogue['recipes'][string][];
  if (recipes.length === 0) throw new Error(`No recipes in ${folder}: is DATA_DIR right?`);
  return {
    v: 1,
    recipes: Object.fromEntries(recipes.map((recipe) => [recipe.id, recipe])),
    menus: readFolder(join(folder, 'menus')) as Catalogue['menus'],
  };
}
