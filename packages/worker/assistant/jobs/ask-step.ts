/** Answers a question about one step. It changes nothing. */
import { forReadingOut, type AssistantJobs, type RecipeMap } from '@cooking-assistant/core';
import * as z from 'zod';
import { ApiError } from '../../api/api-error.ts';
import { cookedMeal } from '../../cooks/meal.ts';
import { library } from '../../data/library.ts';
import { recipesForMeal } from '../../proposals/judge.ts';
import { tableFor } from '../../proposals/table.ts';
import { askModel } from '../ask.ts';
import { equipmentAtHome, equipmentFor } from '../facts.ts';
import type { Job, JobInput } from '../job.ts';

const answerShape = z.object({ answer: z.string().trim().min(1) });

/** A planned step is named by the recipes it was reached through: dish/part/step.2 */
function findStep(planned: string, recipes: RecipeMap) {
  const names = planned.split('/');
  const recipe = recipes[names.at(-2) ?? ''];
  const id = names.at(-1)?.replace(/\.\d+$/, '');
  const step = recipe?.steps.find((one) => one.id === id);
  if (!recipe || !step) throw new ApiError('not-found', 'There is no such step.');
  return { recipe, step };
}

async function mealNow({ env, context }: JobInput<AssistantJobs['ask-step']>) {
  const { recipes } = await library(env);
  const plan =
    'plan' in context
      ? (await tableFor(env, context.plan)).saved.plan
      : (await cookedMeal(env, context.cook)).plan;
  return {
    recipes: plan ? recipesForMeal(plan, recipes) : recipes,
    equipment: plan ? await equipmentFor(env, plan) : (await equipmentAtHome(env)).equipment,
  };
}

export const askStep: Job<AssistantJobs['ask-step']> = async (input) => {
  const { recipes, equipment } = await mealNow(input);
  const { recipe, step } = findStep(input.context.step, recipes);
  const facts = { recipe: forReadingOut(recipe, recipes), step, equipment };
  const answer = await askModel(input.env, input.model, {
    job: 'ask-step',
    text: input.text,
    facts,
    shape: answerShape,
    judge: (given) => ({ ok: true, value: given.answer }),
  });
  return { answer };
};
