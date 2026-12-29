/** The mark on a recipe the assistant made up, and how it goes once somebody has cooked it. */
import { flatten, omit, resolveRecipe, type DraftContent } from '@cooking-assistant/core';
import type { NewFile } from '../adapters/github.ts';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { library, type Library } from './library.ts';
import { asFile, save } from './save.ts';

/** Checking a made-up recipe is not cooking it, so whatever a screen sends, it is still untested. */
export const stillUntested = <T extends object>({ recipe, parts }: { recipe: T; parts: T[] }) => ({
  recipe: { ...recipe, untested: true },
  parts: parts.map((part) => ({ ...part, untested: true })),
});

export const isMadeUp = ({ recipe }: DraftContent): boolean => recipe.untested === true;

/** The files of those among these recipes that were untested, now that they have been cooked. */
export const nowCooked = ({ recipes }: Library, ids: readonly string[]): NewFile[] =>
  ids.flatMap((id) => {
    const recipe = Object.hasOwn(recipes, id) ? recipes[id] : undefined;
    const cooked = recipe?.untested && omit(recipe, ['untested']);
    return cooked ? [asFile(`recipes/${id}.json`, cooked)] : [];
  });

/** Whoever cooked a dish has cooked its parts too. Saying so again changes nothing. */
export async function markCooked(env: Env, id: string, by: string): Promise<void> {
  const now = await library(env);
  const { recipes } = now;
  if (!Object.hasOwn(recipes, id)) throw new ApiError('not-found', 'There is no such recipe.');
  const filesIn = (books: Library) => {
    const resolution = resolveRecipe(id, books.recipes);
    const all = resolution.ok ? flatten(resolution.resolved).map(({ recipe }) => recipe.id) : [id];
    return nowCooked(books, [...new Set(all)]);
  };
  if (filesIn(now).length === 0) return;
  await save(env, by, (books) => ({
    summary: `Cooked for the first time: ${recipes[id]?.name ?? id}`,
    files: filesIn(books),
  }));
}
