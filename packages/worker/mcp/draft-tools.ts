/**
 * What lets a chat change a recipe nobody has saved yet. It changes at once, can be put back in the
 * app, and is saved only by a person there.
 */
import { forReadingOut, type Draft } from '@cooking-assistant/core';
import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';
import { ApiError } from '../api/api-error.ts';
import { text } from '../api/shapes.ts';
import config from '../config/assistant.json';
import { library } from '../data/library.ts';
import type { Env } from '../env.ts';
import { applyToDraft } from '../proposals/change-draft.ts';
import { getDraft } from '../store/drafts.ts';
import { CHANGES, offer, READS, say, type Caller } from './answer.ts';
import { HOW_TO_CHANGE, pageAt, recipeChanges, recipeId } from './change-shape.ts';
import { describeDraft } from './describe.ts';

/** The photos it was read from, and what was typed with them, stay in the app. */
async function tellDraft(env: Env, draft: Omit<Draft, 'v'>) {
  const { id, revision, flags, said, changed, recipe, parts } = draft;
  const { recipes: saved } = await library(env);
  const all = {
    ...saved,
    ...Object.fromEntries([recipe, ...parts].map((one) => [one.id, one])),
  };
  const read = {
    ...{ id, revision, flags },
    ...(said && { said }),
    ...(changed && { changed }),
    recipe: forReadingOut(recipe, all),
    parts: parts.map((part) => forReadingOut(part, all)),
    page: pageAt(env, '/drafts/', { id }),
  };
  return say(describeDraft(read), read);
}

export function offerDraftTools(server: McpServer, { env }: Caller) {
  offer(server, 'get_draft', {
    title: 'Read a recipe that is not saved yet',
    description:
      'One recipe waiting to be checked and saved, with its parts. Its id is under `drafts` in ' +
      'find_recipes. `flags` is what a person still has to check. `changed` is the last change ' +
      'somebody asked for, and `said` what was said of it before. `allergens` is all that is known, and nobody has checked a draft: ' +
      'never call it free of anything.',
    inputSchema: z.object({ id: recipeId }),
    annotations: READS,
    async run({ id }) {
      const draft = await getDraft(env, id);
      if (!draft) throw new ApiError('not-found', 'There is no draft with that id.');
      return tellDraft(env, draft);
    },
  });
  offer(server, 'change_draft', {
    title: 'Change a recipe that is not saved yet',
    description:
      'Changes a recipe nobody has saved yet, at once, such as swapping an ingredient. Read it ' +
      'with get_draft first and send its `revision`. The app can put back only the last set, so ' +
      'send every change that belongs together in one. It does not save the recipe: the person ' +
      'does that in the app. ' +
      HOW_TO_CHANGE,
    inputSchema: z.object({
      id: recipeId.describe('The id of the draft, not of the recipe in it.'),
      revision: z.number().int().nonnegative().describe('The one get_draft answered with.'),
      asked: text.describe('What the person asked for, in their words.'),
      answer: text
        .optional()
        .describe('What you told the person about it, in a sentence or two. The app shows both.'),
      changes: recipeChanges.max(config.maxProposals),
    }),
    annotations: CHANGES,
    run: async ({ id, ...wanted }) => tellDraft(env, await applyToDraft(env, id, wanted)),
  });
}
