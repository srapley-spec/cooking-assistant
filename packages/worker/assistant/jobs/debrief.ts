/** Turns what somebody says after a meal into feedback and recipe changes, all to be accepted. */
import { under, type Target } from '@cooking-assistant/core';
import * as z from 'zod';
import limits from '../../config/limits.json';
import { cookedMeal, targetsOf, type CookedMeal } from '../../cooks/meal.ts';
import { library } from '../../data/library.ts';
import { withoutReasons } from '../../meals/reasons.ts';
import { describeFeedback } from '../../proposals/describe-people.ts';
import { judgeRecipeChange } from '../../proposals/judge.ts';
import { showProposals } from '../../proposals/show.ts';
import type { FeedbackChange } from '../../proposals/types.ts';
import { addProposals, type NewProposal } from '../../store/proposals.ts';
import { askModel, type Judged } from '../ask.ts';
import { judgeChanges, valueChanges } from '../changes.ts';
import { howItWent } from '../how-it-went.ts';
import type { Job } from '../job.ts';
import { RECIPE_FORMAT } from '../recipe-format.ts';

const said = z.object({
  target: z.object({ level: z.enum(['menu', 'course', 'recipe', 'step']), id: z.string() }),
  text: z.string().trim().min(1).max(limits.maxTextLength),
  verdict: z.enum(['keep', 'change', 'note']),
});
const answerShape = z.object({
  feedback: z.array(said).max(limits.maxReadings),
  changes: valueChanges,
});

const isAbout = (target: Target, meal: CookedMeal) =>
  targetsOf(meal).some(({ level, id }) => level === target.level && id === target.id);

function judgeFeedback(
  feedback: z.infer<typeof said>[],
  meal: CookedMeal,
  toProposal: (one: z.infer<typeof said>) => NewProposal,
): Judged<NewProposal[]> {
  const errors = feedback.flatMap(({ target }, index) =>
    isAbout(target, meal)
      ? []
      : under(`feedback/${index}`, [{ path: 'target', message: 'is not part of this meal' }]),
  );
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: feedback.map(toProposal) };
}

export const debrief: Job<{ cook: string }> = async ({ env, model, by, text, context }) => {
  const books = await library(env);
  const meal = await cookedMeal(env, context.cook);
  const { isExample } = model;
  const toProposal = (one: z.infer<typeof said>): NewProposal => {
    const change: FeedbackChange = { kind: 'feedback', cook: context.cook, by, ...one };
    const shown = describeFeedback(change, books.recipes);
    return { change, shown, was: null, reason: 'From what you said.', from: 'app', isExample };
  };
  const proposals = await askModel(env, model, {
    job: 'debrief',
    text,
    facts: {
      recipes: meal.recipeIds.flatMap((id) => books.recipes[id] ?? []),
      recipeFormat: RECIPE_FORMAT,
      changesForThisMeal: withoutReasons(meal.adaptations),
      canBeAbout: targetsOf(meal),
      howItWent: howItWent(meal.happened),
    },
    shape: answerShape,
    judge({ feedback, changes }) {
      const understood = judgeFeedback(feedback, meal, toProposal);
      const judged = judgeChanges(
        changes,
        (change) => judgeRecipeChange(change, books),
        (change) => ({ kind: 'recipe', cook: context.cook, ...change }),
        { from: 'app', isExample },
      );
      if (understood.ok && judged.ok) {
        return { ok: true, value: [...understood.value, ...judged.value] };
      }
      return {
        ok: false,
        errors: [understood, judged].flatMap((part) => (part.ok ? [] : part.errors)),
      };
    },
  });
  return { proposals: await showProposals(env, await addProposals(env, proposals)) };
};
