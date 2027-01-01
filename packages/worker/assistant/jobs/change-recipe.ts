/** Changes a saved recipe for good: "use less sugar". */
import { usedIn, type Recipe } from '@cooking-assistant/core';
import * as z from 'zod';
import { library, type Library } from '../../data/library.ts';
import {
  judgeTogether,
  suggestInstead,
  suggestedFor,
  whatWasSuggested,
  withParts,
} from '../../proposals/recipe-changes.ts';
import { inTurn } from '../../proposals/judge.ts';
import { showProposals } from '../../proposals/show.ts';
import { askModel } from '../ask.ts';
import { valueChanges } from '../changes.ts';
import { foodAtHome } from '../cupboard.ts';
import { newGaps } from '../draft-flags.ts';
import { whoIsEating } from '../eating.ts';
import { equipmentAtHome, feedbackAbout, needsWithoutNames } from '../facts.ts';
import type { Job } from '../job.ts';
import { RECIPE_FORMAT } from '../recipe-format.ts';

const answerShape = z.object({ changes: valueChanges, answer: z.string().optional() });

/** The recipe and its parts as they would be with every change accepted. */
function afterAll(changes: z.infer<typeof valueChanges>, books: Library, recipes: Recipe[]) {
  const judge = inTurn(books);
  const changed = new Map<string, Recipe>();
  for (const change of changes) {
    const judged = judge(change);
    if (judged.ok) changed.set(judged.after.id, judged.after);
  }
  const [recipe, ...parts] = recipes.map((one) => changed.get(one.id) ?? one);
  return recipe ? { recipe, parts } : undefined;
}

const UNSAID =
  'A step this changes does not say which of your equipment to use, or how to set it. Check it before you accept.';

export const changeRecipe: Job<{ recipe: string }> = async ({ env, model, text, context }) => {
  const books = await library(env);
  const recipes = withParts(books, context.recipe);
  const inside = new Set(recipes.map(({ id }) => id));
  const uses = usedIn(books);
  const earlier = await suggestedFor(env, context.recipe);
  const eating = await whoIsEating(env, undefined);
  const { household } = eating;
  const home = await equipmentAtHome(env);
  const [recipe, ...parts] = recipes;
  const { proposals, answer, isUnsaid } = await askModel(env, model, {
    job: 'change-recipe',
    text,
    facts: {
      recipes,
      usedElsewhere: [...inside].filter((id) => uses[id]?.recipes.some((one) => !inside.has(one))),
      suggested: earlier.flatMap(whatWasSuggested),
      recipeFormat: RECIPE_FORMAT,
      ...home,
      ...(await foodAtHome(env, eating)),
      ...needsWithoutNames(household, eating.coming),
      feedback: await feedbackAbout(env, recipes, household),
    },
    shape: answerShape,
    judge(given) {
      const judged = judgeTogether(given.changes, {
        ...{ recipe: context.recipe, books },
        origin: { from: 'app', isExample: model.isExample },
      });
      if (!judged.ok) return judged;
      // Held to the equipment at home as a change to a draft is: only what the change brings in.
      const after = afterAll(given.changes, books, recipes);
      const better = recipe && after ? newGaps({ before: { recipe, parts }, after }, home) : [];
      const value = { proposals: judged.value, answer: given.answer, isUnsaid: better.length > 0 };
      return { ok: true, value, better };
    },
  });
  const stored = await suggestInstead(env, context.recipe, proposals);
  const said = [answer, isUnsaid && UNSAID].filter(Boolean).join(' ');
  return { proposals: await showProposals(env, stored), ...(said && { answer: said }) };
};
