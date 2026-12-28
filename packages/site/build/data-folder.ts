/** Reads a data folder and refuses it if anything in it is wrong. What is read here is published. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  under,
  validateCategories,
  validateCook,
  validateFoodSafety,
  validateMenu,
  validateRecipe,
  type Categories,
  type Checked,
  type CookRecord,
  type FoodSafety,
  type Menu,
  type Problem,
  type Recipe,
  type RecipeMap,
} from '@cooking-assistant/core';

export interface DataFolder {
  recipes: RecipeMap;
  menus: Menu[];
  cooks: CookRecord[];
  /** Absent until a person has edited the lists. */
  categories: Categories | undefined;
}

interface DataFile {
  path: string;
  json: unknown;
}

function parse(folder: string, path: string): DataFile {
  try {
    return { path, json: JSON.parse(readFileSync(join(folder, path), 'utf8')) as unknown };
  } catch (cause) {
    throw new Error(`${path} in ${folder} cannot be read as JSON`, { cause });
  }
}

const filesIn = (folder: string, name: string): DataFile[] =>
  existsSync(join(folder, name))
    ? readdirSync(join(folder, name))
        .filter((file) => file.endsWith('.json'))
        .sort()
        .map((file) => parse(folder, `${name}/${file}`))
    : [];

const optional = (folder: string, path: string): DataFile[] =>
  existsSync(join(folder, path)) ? [parse(folder, path)] : [];

const idOf = ({ json }: DataFile): string => String((json as { id?: unknown } | null)?.id);

/** Everything is found by its id, and the id by the file name, so the two must agree. */
const misnamed = (file: DataFile): Problem[] =>
  file.path.endsWith(`/${idOf(file)}.json`)
    ? []
    : [{ path: `${file.path}/id`, message: 'is not the same as the file name' }];

export function readDataFolder(folder: string): DataFolder {
  const recipeFiles = filesIn(folder, 'recipes');
  if (recipeFiles.length === 0) throw new Error(`No recipes in ${folder}: is DATA_DIR right?`);
  const menuFiles = filesIn(folder, 'menus');
  const cookFiles = filesIn(folder, 'cooks');
  const categoryFiles = optional(folder, 'config/categories.json');
  const foodSafetyFiles = optional(folder, 'config/food-safety.json');

  const recipes = Object.fromEntries(recipeFiles.map((file) => [idOf(file), file.json as Recipe]));
  const foodSafety = foodSafetyFiles[0]?.json as FoodSafety | undefined;
  const check = (files: DataFile[], validate: (json: unknown) => Checked): Problem[] =>
    files.flatMap(({ path, json }) => under(path, validate(json).errors));

  const problems = [
    ...[...recipeFiles, ...menuFiles, ...cookFiles].flatMap(misnamed),
    ...check(foodSafetyFiles, validateFoodSafety),
    ...check(categoryFiles, validateCategories),
    ...check(recipeFiles, (json) => validateRecipe(json, { recipes, foodSafety })),
    ...check(menuFiles, (json) => validateMenu(json, { recipes })),
    ...check(cookFiles, validateCook),
  ];
  if (problems.length > 0) {
    const lines = problems.map(({ path, message }) => `  ${path}: ${message}`);
    throw new Error(`The data in ${folder} cannot be published:\n${lines.join('\n')}`);
  }
  return {
    recipes,
    menus: menuFiles.map(({ json }) => json as Menu),
    cooks: cookFiles.map(({ json }) => json as CookRecord),
    categories: categoryFiles[0]?.json as Categories | undefined,
  };
}
