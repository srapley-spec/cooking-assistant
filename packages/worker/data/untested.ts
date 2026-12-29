/**
 * Whether anybody here has cooked a recipe. It is private, so it is kept apart from the recipe,
 * which is public. `untested` on a recipe about to be saved says how a new one starts, and `save`
 * takes it off before anything is committed.
 */
import {
  flatten,
  omit,
  resolveRecipe,
  type DraftContent,
  type Recipe,
  type RecipeMap,
} from '@cooking-assistant/core';
import type { NewFile } from '../adapters/github.ts';
import { ApiError } from '../api/api-error.ts';
import { recipesTo } from '../cooks/step-path.ts';
import type { Env } from '../env.ts';
import { cookedMarks, markAll } from '../store/cooked.ts';
import { stepsWrittenUp } from './copy.ts';
import { copiedLibrary, library } from './library.ts';

/** Every new recipe starts like this, whatever a screen or an assistant sends. */
export const asUntested = <T extends object>(recipe: T) => ({ ...recipe, untested: true as const });

/** For one the person says they cook already. */
const asCooked = <T extends { untested?: unknown }>(recipe: T) => omit(recipe, ['untested']);

/** Only a made-up draft has the mark before it is saved. One read from somewhere may be an old favourite. */
const isMadeUp = ({ recipe }: DraftContent): boolean => recipe.untested === true;

interface Sent<T> {
  recipe: T;
  parts: T[];
  /** The person's word that they cook it already. */
  cooked: boolean;
}

/** A draft as it is saved. Nobody can have cooked one that was only just made up. */
export function asSaved<T extends object>(draft: DraftContent, { recipe, parts, cooked }: Sent<T>) {
  const mark = cooked && !isMadeUp(draft) ? asCooked : asUntested;
  return { recipe: mark(recipe), parts: parts.map((part) => mark(part)) };
}

/**
 * Whether each has been cooked. One never marked here was saved before the marks were private. It
 * may still say in its public file that nobody has cooked it. If it says nothing, it has been cooked
 * if a meal written up afterwards has it, and otherwise nobody has said so.
 */
async function whetherCooked(env: Env): Promise<(recipe: Recipe) => boolean> {
  const [marks, steps] = await Promise.all([cookedMarks(env), stepsWrittenUp(env)]);
  const recorded = new Set(
    steps.filter(({ status }) => status !== 'skipped').flatMap(({ id }) => recipesTo(id)),
  );
  return ({ id, untested }) => marks.get(id) ?? (!untested && recorded.has(id));
}

/** The ids of the recipes nobody here has cooked yet. */
export async function notCookedIn(env: Env, recipes: RecipeMap): Promise<string[]> {
  const isCooked = await whetherCooked(env);
  return Object.values(recipes)
    .filter((recipe) => !isCooked(recipe))
    .map(({ id }) => id);
}

const RECIPE_FILE = /^recipes\/.*\.json$/;

/**
 * Takes the mark off recipes about to be made public, and says what to keep of it here. A recipe
 * there is already keeps the mark it has, whatever was sent.
 */
export async function keptApart(env: Env, files: NewFile[], stored: RecipeMap) {
  const isCooked = await whetherCooked(env);
  const marks = new Map<string, boolean>();
  const publicFiles = files.map((file) => {
    if (!RECIPE_FILE.test(file.path) || typeof file.content !== 'string') return file;
    const recipe = JSON.parse(file.content) as Recipe;
    const known = Object.hasOwn(stored, recipe.id) ? stored[recipe.id] : undefined;
    marks.set(recipe.id, known ? isCooked(known) : !recipe.untested);
    return { ...file, content: `${JSON.stringify(asCooked(recipe), null, 2)}\n` };
  });
  return { files: publicFiles, marks };
}

/** Marks those of these that there are. Nothing about it is public. */
export async function setCooked(env: Env, ids: readonly string[], cooked: boolean): Promise<void> {
  const { recipes } = await copiedLibrary(env);
  const known = ids.filter((id) => Object.hasOwn(recipes, id));
  await markAll(env, new Map(known.map((id) => [id, cooked])));
}

/** A dish and everything in it. */
async function inside(env: Env, id: string): Promise<string[]> {
  const { recipes } = await library(env);
  if (!Object.hasOwn(recipes, id)) throw new ApiError('not-found', 'There is no such recipe.');
  const resolution = resolveRecipe(id, recipes);
  const all = resolution.ok ? flatten(resolution.resolved).map(({ recipe }) => recipe.id) : [];
  return [...new Set([id, ...all])];
}

/** Whoever cooked a dish has cooked its parts too. */
export const markCooked = async (env: Env, id: string): Promise<void> =>
  setCooked(env, await inside(env, id), true);

/**
 * Takes that back. `recipes` are the ones that were marked with it, so that a part cooked before,
 * in something else, stays cooked. Without them only the recipe itself goes back.
 */
export async function markNotCooked(
  env: Env,
  id: string,
  recipes: readonly string[],
): Promise<void> {
  const known = await inside(env, id);
  if (recipes.some((one) => !known.includes(one))) {
    throw new ApiError('invalid', 'One of these is not this recipe or a part of it.');
  }
  await setCooked(env, [id, ...recipes], false);
}
