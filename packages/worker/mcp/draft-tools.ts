/**
 * What lets a chat change a recipe nobody has saved yet. It changes at once, can be put back in the
 * app, and is saved only by a person there.
 */
import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';
import { ApiError } from '../api/api-error.ts';
import { text } from '../api/shapes.ts';
import config from '../config/assistant.json';
import type { Env } from '../env.ts';
import { withNamesHidden, withPlainMarks } from '../assistant/names-in-draft.ts';
import type { Pseudonyms } from '../assistant/pseudonyms.ts';
import { applyToDraft } from '../proposals/change-draft.ts';
import { getDraft } from '../store/drafts.ts';
import { CHANGES, offer, READS, say, type Caller } from './answer.ts';
import { HOW_TO_CHANGE, recipeChanges, recipeId } from './change-shape.ts';
import { describeDraft } from './describe.ts';
import { namesToHide } from './hidden-names.ts';
import { tellDraft, type ToldDraft } from './tell-draft.ts';

async function draftWith(env: Env, id: string) {
  const draft = await getDraft(env, id);
  if (!draft) throw new ApiError('not-found', 'There is no draft with that id.');
  return draft;
}

const answer = (read: ToldDraft) => say(describeDraft(read), read);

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
      return answer(await tellDraft(env, await draftWith(env, id), await namesToHide(env)));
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
      return answer(await tellDraft(env, await changeIt(env, id, wanted, names), names));
    },
  });
}
