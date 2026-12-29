/** The mark on a recipe nobody here has cooked yet: how it gets it, loses it and gets it back. */
import {
  flatten,
  omit,
  resolveRecipe,
  type DraftContent,
  type Recipe,
} from '@cooking-assistant/core';
import type { NewFile } from '../adapters/github.ts';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { library, type Library } from './library.ts';
import { asFile, save } from './save.ts';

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

const storedIn = ({ recipes }: Library, id: string): Recipe | undefined =>
  Object.hasOwn(recipes, id) ? recipes[id] : undefined;

/** The files of those among these recipes that were untested, now that they have been cooked. */
export const nowCooked = (books: Library, ids: readonly string[]): NewFile[] =>
  ids.flatMap((id) => {
    const recipe = storedIn(books, id);
    return recipe?.untested ? [asFile(`recipes/${id}.json`, asCooked(recipe))] : [];
  });

const nowUntested = (books: Library, ids: readonly string[]): NewFile[] =>
  ids.flatMap((id) => {
    const recipe = storedIn(books, id);
    return recipe && !recipe.untested ? [asFile(`recipes/${id}.json`, asUntested(recipe))] : [];
  });

/** A dish and everything in it. */
function inside({ recipes }: Library, id: string): string[] {
  const resolution = resolveRecipe(id, recipes);
  const all = resolution.ok ? flatten(resolution.resolved).map(({ recipe }) => recipe.id) : [id];
  return [...new Set(all)];
}

interface Marking {
  said: string;
  /** The recipe the person was looking at. */
  id: string;
  filesIn: (books: Library) => NewFile[];
}

/**
 * Saying what is so already changes nothing, and makes no commit. The commit is public, so it does
 * not say who cooked.
 */
async function mark(env: Env, { said, id, filesIn }: Marking): Promise<void> {
  const now = await library(env);
  const recipe = storedIn(now, id);
  if (!recipe) throw new ApiError('not-found', 'There is no such recipe.');
  if (filesIn(now).length === 0) return;
  await save(env, null, (books) => ({ summary: `${said}: ${recipe.name}`, files: filesIn(books) }));
}

/** Whoever cooked a dish has cooked its parts too. */
export const markCooked = (env: Env, id: string): Promise<void> =>
  mark(env, {
    id,
    said: 'Cooked for the first time',
    filesIn: (books) => nowCooked(books, inside(books, id)),
  });

/**
 * Takes that back. `recipes` are the ones that lost the mark with it, so that a part cooked before,
 * in something else, stays cooked. Without them only the recipe itself is marked.
 */
export async function markNotCooked(
  env: Env,
  id: string,
  recipes: readonly string[],
): Promise<void> {
  const now = await library(env);
  const known = inside(now, id);
  if (storedIn(now, id) && recipes.some((one) => !known.includes(one))) {
    throw new ApiError('invalid', 'One of these is not this recipe or a part of it.');
  }
  await mark(env, {
    id,
    said: 'Not cooked yet',
    filesIn: (books) => nowUntested(books, [id, ...recipes.filter((one) => one !== id)]),
  });
}
