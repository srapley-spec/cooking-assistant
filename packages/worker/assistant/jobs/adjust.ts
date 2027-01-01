/** Changes one meal: "make it work with one oven". */
import { whoCounts } from '@cooking-assistant/core';
import * as z from 'zod';
import { library } from '../../data/library.ts';
import { judgeMealChange } from '../../proposals/judge.ts';
import { showProposals } from '../../proposals/show.ts';
import { tableFor } from '../../proposals/table.ts';
import { addProposals } from '../../store/proposals.ts';
import { askModel } from '../ask.ts';
import { judgeChanges, valueChanges } from '../changes.ts';
import { cupboardAtHome } from '../cupboard.ts';
import {
  equipmentFor,
  feedbackAbout,
  mealFacts,
  mealRecipes,
  needsWithoutNames,
} from '../facts.ts';
import type { Job } from '../job.ts';
import { RECIPE_FORMAT } from '../recipe-format.ts';

const answerShape = z.object({ changes: valueChanges, answer: z.string().optional() });

export const adjust: Job<{ plan: string }> = async ({ env, model, text, context }) => {
  const books = await library(env);
  const table = await tableFor(env, context.plan);
  const { household, saved } = table;
  const { plan } = saved;
  const coming = household ? whoCounts(household, saved.coming) : undefined;
  const recipes = mealRecipes(plan, books.recipes);
  const { proposals, answer } = await askModel(env, model, {
    job: 'adjust',
    text,
    facts: {
      meal: mealFacts(plan),
      recipes,
      recipeFormat: RECIPE_FORMAT,
      equipment: await equipmentFor(env, plan),
      ...(plan.kitchen === 'home' && (await cupboardAtHome(env, { household, coming }))),
      ...needsWithoutNames(household, coming),
      feedback: await feedbackAbout(env, recipes, household),
    },
    shape: answerShape,
    judge(given) {
      const judged = judgeChanges(
        given.changes,
        (change) => judgeMealChange(change, books, table),
        (change) => ({ kind: 'meal', plan: context.plan, ...change }),
        { from: 'app', isExample: model.isExample },
      );
      return judged.ok
        ? { ok: true, value: { proposals: judged.value, answer: given.answer } }
        : judged;
    },
  });
  const stored = await addProposals(env, proposals);
  return { proposals: await showProposals(env, stored), ...(answer && { answer }) };
};
