/** Changes a draft that is waiting to be saved: "I have plain flour but no self-raising". */
import type { DraftContent } from '@cooking-assistant/core';
import * as z from 'zod';
import { openDraft } from '../../proposals/change-draft.ts';
import { askModel } from '../ask.ts';
import { valueChanges } from '../changes.ts';
import { cupboardAtHome } from '../cupboard.ts';
import { whoIsEating } from '../eating.ts';
import { equipmentAtHome, feedbackAbout } from '../facts.ts';
import type { Job } from '../job.ts';
import { NOBODY, pseudonyms } from '../pseudonyms.ts';
import { RECIPE_FORMAT } from '../recipe-format.ts';

const answerShape = z.object({ changes: valueChanges, answer: z.string().optional() });

interface Context extends DraftContent {
  draft: string;
  revision?: number | undefined;
}

/**
 * The draft is sent as it stands on the screen, with whatever was corrected by hand. What comes
 * back takes its place, because nothing in a draft is saved until a person says so.
 */
export const changeDraft: Job<Context> = async ({ env, model, text, context }) => {
  const { draft: id, revision, ...content } = context;
  const draft = await openDraft(env, id, { revision, content });
  const recipes = [draft.before.recipe, ...draft.before.parts];
  const eating = await whoIsEating(env, undefined);
  const { household } = eating;
  const { hide, repeatedIn } = pseudonyms(household ?? NOBODY);

  const { good, answer } = await askModel(env, model, {
    job: 'change-draft',
    text: hide(text),
    facts: {
      recipes,
      recipeFormat: RECIPE_FORMAT,
      ...(await equipmentAtHome(env)),
      ...(await cupboardAtHome(env, eating)),
      feedback: await feedbackAbout(env, recipes, household),
    },
    shape: answerShape,
    judge(given) {
      const named = repeatedIn(given);
      if (named.length > 0) return { ok: false, errors: named };
      const judged = draft.judge(given.changes, model.isExample);
      return judged.ok ? { ok: true, value: { good: judged.value, answer: given.answer } } : judged;
    },
  });

  const words = answer && { answer };
  if (good.changes.length === 0) return { ...words };
  await draft.keep(good, text);
  return { draft: { id }, ...words };
};
