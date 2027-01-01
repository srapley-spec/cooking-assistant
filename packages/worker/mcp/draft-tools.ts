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
import { saysWhatToAvoid } from '../assistant/made-to-be.ts';
import { withNamesHidden, withPlainMarks } from '../assistant/names-in-draft.ts';
import type { Pseudonyms } from '../assistant/pseudonyms.ts';
import { applyToDraft } from '../proposals/change-draft.ts';
import { getDraft } from '../store/drafts.ts';
import { CHANGES, offer, READS, say, type Caller } from './answer.ts';
import { HOW_TO_CHANGE, pageAt, recipeChanges, recipeId } from './change-shape.ts';
import { describeDraft } from './describe.ts';
import { namesToHide } from './hidden-names.ts';

async function draftWith(env: Env, id: string) {
  const draft = await getDraft(env, id);
  if (!draft) throw new ApiError('not-found', 'There is no draft with that id.');
  return draft;
}

/**
 * The photos it was read from, what was typed with them and what was said about it stay in the
 * app: people say there who a recipe is for and what they cannot eat.
 */
async function tellDraft(env: Env, draft: Omit<Draft, 'v'>, { hide }: Pseudonyms) {
  const { id, revision, example, changed, recipe: asKept, parts: partsKept, flags: marks } = draft;
  const kept = withPlainMarks({ recipe: asKept, parts: partsKept, flags: marks }, hide);
  const { recipe, parts, flags } = withNamesHidden(kept, hide);
  const { recipes: saved } = await library(env);
  const all = {
    ...saved,
    ...Object.fromEntries([recipe, ...parts].map((one) => [one.id, one])),
  };
  const read = {
    ...{ id, revision },
    ...(example && { example }),
    flags: flags.filter((flag) => !saysWhatToAvoid(flag)),
    ...(changed && { changed: withNamesHidden(changed.changes, hide) }),
    recipe: forReadingOut(recipe, all),
    parts: parts.map((part) => forReadingOut(part, all)),
    page: pageAt(env, '/drafts/', { id }),
  };
  return say(describeDraft(read), read);
}

type Wanted = Omit<Parameters<typeof applyToDraft>[2], 'content' | 'flags'>;

/** Changes it under the ids the chat was shown. A refusal names nobody either. */
async function changeIt(env: Env, id: string, wanted: Wanted, { hide, repeatedIn }: Pseudonyms) {
  const madeUp = repeatedIn(wanted);
  if (madeUp.length > 0) {
    throw new ApiError('invalid', 'This uses an id in place of a name.', madeUp);
  }
  const { recipe, parts, flags } = await draftWith(env, id);
  const { flags: marks, ...content } = withPlainMarks({ recipe, parts, flags }, hide);
  try {
    return await applyToDraft(env, id, { ...wanted, content, flags: marks });
  } catch (thrown) {
    if (!(thrown instanceof ApiError)) throw thrown;
    throw new ApiError(thrown.code, thrown.message, withNamesHidden(thrown.details, hide));
  }
}

export function offerDraftTools(server: McpServer, { env }: Caller) {
  offer(server, 'get_draft', {
    title: 'Read a recipe that is not saved yet',
    description:
      'One recipe waiting to be checked and saved, with its parts. Its id is under `drafts` in ' +
      'find_recipes. `flags` is what a person still has to check. `changed` is the last set of ' +
      'changes. `example` means it was made up as an example, so nobody should cook it. A name ' +
      'is given as an id such as person-1: never send one back. `allergens` is all that is ' +
      'known, and nobody has checked a draft: never call it free of anything.',
    inputSchema: z.object({ id: recipeId }),
    annotations: READS,
    async run({ id }) {
      return tellDraft(env, await draftWith(env, id), await namesToHide(env));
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
    async run({ id, ...wanted }) {
      const names = await namesToHide(env);
      return tellDraft(env, await changeIt(env, id, wanted, names), names);
    },
  });
}
