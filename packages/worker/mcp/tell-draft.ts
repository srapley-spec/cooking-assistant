/** What a chat is told of a recipe that is not saved yet. */
import { forReadingOut, type Draft } from '@cooking-assistant/core';
import { library } from '../data/library.ts';
import type { Env } from '../env.ts';
import { pageAt } from './change-shape.ts';

/** The photos it was read from, and what was typed with them, stay in the app. */
export async function tellDraft(env: Env, draft: Omit<Draft, 'v'>) {
  const { id, revision, example, flags, howMuch, said, changed, recipe, parts } = draft;
  const { recipes: saved } = await library(env);
  const all = {
    ...saved,
    ...Object.fromEntries([recipe, ...parts].map((one) => [one.id, one])),
  };
  return {
    ...{ id, revision },
    ...(example && { example }),
    flags,
    ...(howMuch && { howMuch }),
    ...(said && { said }),
    ...(changed && { changed }),
    recipe: forReadingOut(recipe, all),
    parts: parts.map((part) => forReadingOut(part, all)),
    page: pageAt(env, '/drafts/', { id }),
  };
}

export type ToldDraft = Awaited<ReturnType<typeof tellDraft>>;
