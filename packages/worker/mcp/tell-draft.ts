/** What a chat is told of a recipe that is not saved yet. */
import { forReadingOut, type Draft } from '@cooking-assistant/core';
import { saysWhatToAvoid } from '../assistant/made-to-be.ts';
import { withNamesHidden, withPlainMarks } from '../assistant/names-in-draft.ts';
import type { Pseudonyms } from '../assistant/pseudonyms.ts';
import { library } from '../data/library.ts';
import type { Env } from '../env.ts';
import { pageAt } from './change-shape.ts';

/**
 * The photos it was read from, what was typed with them and what was said about it stay in the
 * app: people say there who a recipe is for and what they cannot eat.
 */
export async function tellDraft(env: Env, draft: Omit<Draft, 'v'>, { hide }: Pseudonyms) {
  const { id, revision, example, changed, recipe: asKept, parts: partsKept, flags: marks } = draft;
  const kept = withPlainMarks({ recipe: asKept, parts: partsKept, flags: marks }, hide);
  const { recipe, parts, flags } = withNamesHidden(kept, hide);
  const { recipes: saved } = await library(env);
  const all = {
    ...saved,
    ...Object.fromEntries([recipe, ...parts].map((one) => [one.id, one])),
  };
  return {
    ...{ id, revision },
    ...(example && { example }),
    flags: flags.filter((flag) => !saysWhatToAvoid(flag)),
    ...(changed && { changed: withNamesHidden(changed.changes, hide) }),
    recipe: forReadingOut(recipe, all),
    parts: parts.map((part) => forReadingOut(part, all)),
    page: pageAt(env, '/drafts/', { id }),
  };
}

export type ToldDraft = Awaited<ReturnType<typeof tellDraft>>;
