/** Talks over a draft that is waiting to be saved, and changes it: "I have no self-raising flour". */
import type { DraftContent } from '@cooking-assistant/core';
import * as z from 'zod';
import { ApiError } from '../../api/api-error.ts';
import { openDraft } from '../../proposals/change-draft.ts';
import { askModel } from '../ask.ts';
import { valueChanges } from '../changes.ts';
import { foodAtHome } from '../cupboard.ts';
import { whoIsEating } from '../eating.ts';
import { newGaps } from '../draft-flags.ts';
import { equipmentAtHome, feedbackAbout, needsWithoutNames } from '../facts.ts';
import type { Job } from '../job.ts';
import { withNamesHidden, withPlainIds } from '../names-in-draft.ts';
import { NOBODY, pseudonyms } from '../pseudonyms.ts';
import { howMuchFacts, stillWanted } from '../wanted-size.ts';
import { RECIPE_FORMAT } from '../recipe-format.ts';

const answerShape = z.object({ changes: valueChanges, answer: z.string().trim().min(1) });

interface Context extends DraftContent {
  draft: string;
  revision?: number | undefined;
}

/** The fixed example must never end up in a recipe that can be saved. */
const noAssistant = () =>
  new ApiError('invalid', 'No assistant is connected to the app yet, so nothing was changed.');

/**
 * The draft is sent as it stands on the screen, with whatever was corrected by hand. What comes
 * back takes its place, because nothing in a draft is saved until a person says so.
 */
export const changeDraft: Job<Context> = async ({ env, model, text, context }) => {
  const { draft: id, revision, ...content } = context;
  const { household } = await whoIsEating(env, undefined);
  const { hide, repeatedIn } = pseudonyms(household ?? NOBODY);
  const draft = await openDraft(env, id, { revision, content: withPlainIds(content, hide) });
  if (model.isExample && !draft.isExample) throw noAssistant();
  const recipes = [draft.before.recipe, ...draft.before.parts];
  // Whoever the draft was made for, not whoever usually eats here.
  const { eating } = draft;
  const home = await equipmentAtHome(env);

  const { good, answer } = await askModel(env, model, {
    job: 'change-draft',
    text: hide(text),
    said: draft.said.map((one) => ({ ...one, text: hide(one.text) })),
    facts: {
      recipes: withNamesHidden(recipes, hide),
      recipeFormat: RECIPE_FORMAT,
      ...howMuchFacts(stillWanted(draft.howMuch, draft.before.recipe), hide),
      ...home,
      ...(await foodAtHome(env, eating, hide)),
      ...needsWithoutNames(household, eating.coming),
      feedback: await feedbackAbout(env, recipes, household),
    },
    shape: answerShape,
    judge(given) {
      const named = repeatedIn(given);
      if (named.length > 0) return { ok: false, errors: named };
      const judged = draft.judge(given.changes, model.isExample);
      if (!judged.ok) return judged;
      const good = judged.value;
      const better = newGaps({ before: draft.before, after: good.after }, home);
      return { ok: true, value: { good, answer: given.answer }, better };
    },
  });

  const talk = { asked: text, answer };
  if (good.changes.length === 0) {
    await draft.keepSaid(talk);
    return { answer };
  }
  await draft.keep(good, talk);
  return { draft: { id }, answer };
};
