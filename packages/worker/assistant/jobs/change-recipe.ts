/** Changes a saved recipe for good: "use less sugar". */
import { usedIn } from '@cooking-assistant/core';
import * as z from 'zod';
import { library } from '../../data/library.ts';
import {
  judgeTogether,
  suggestInstead,
  suggestedFor,
  whatWasSuggested,
  withParts,
} from '../../proposals/recipe-changes.ts';
import { showProposals } from '../../proposals/show.ts';
import { askModel } from '../ask.ts';
import { valueChanges } from '../changes.ts';
import { foodAtHome } from '../cupboard.ts';
import { whoIsEating } from '../eating.ts';
import { equipmentAtHome, feedbackAbout, needsWithoutNames } from '../facts.ts';
import type { Job } from '../job.ts';
import { RECIPE_FORMAT } from '../recipe-format.ts';

const answerShape = z.object({ changes: valueChanges, answer: z.string().optional() });

export const changeRecipe: Job<{ recipe: string }> = async ({ env, model, text, context }) => {
  const books = await library(env);
  const recipes = withParts(books, context.recipe);
  const inside = new Set(recipes.map(({ id }) => id));
  const uses = usedIn(books);
  const earlier = await suggestedFor(env, context.recipe);
  const eating = await whoIsEating(env, undefined);
  const { household } = eating;
  const { proposals, answer } = await askModel(env, model, {
    job: 'change-recipe',
    text,
    facts: {
      recipes,
      usedElsewhere: [...inside].filter((id) => uses[id]?.recipes.some((one) => !inside.has(one))),
      suggested: earlier.flatMap(whatWasSuggested),
      recipeFormat: RECIPE_FORMAT,
      ...(await equipmentAtHome(env)),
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
      return judged.ok
        ? { ok: true, value: { proposals: judged.value, answer: given.answer } }
        : judged;
    },
  });
  const stored = await suggestInstead(env, context.recipe, proposals);
  return { proposals: await showProposals(env, stored), ...(answer && { answer }) };
};
