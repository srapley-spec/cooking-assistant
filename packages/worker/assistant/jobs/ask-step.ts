/** Answers a question about one step. It changes nothing. */
import {
  forReadingOut,
  whoCounts,
  type AssistantJobs,
  type RecipeMap,
  type SavedPlan,
} from '@cooking-assistant/core';
import * as z from 'zod';
import { ApiError } from '../../api/api-error.ts';
import { cookedMeal } from '../../cooks/meal.ts';
import { library } from '../../data/library.ts';
import { requirePlan } from '../../meals/plans.ts';
import { recipesForMeal } from '../../proposals/judge.ts';
import { getHousehold } from '../../store/household.ts';
import { getPlan } from '../../store/plans.ts';
import { askModel } from '../ask.ts';
import { cupboardAtHome } from '../cupboard.ts';
import { equipmentAtHome, equipmentFor, needsWithoutNames } from '../facts.ts';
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

type Input = JobInput<AssistantJobs['ask-step']>;

/** The meal the step is in, and who was picked for it. An example cook has no meal. */
async function savedMeal({ env, context }: Input): Promise<SavedPlan | null> {
  if ('plan' in context) return requirePlan(env, context.plan);
  const { plan } = await cookedMeal(env, context.cook);
  return plan && getPlan(env, plan.id);
}

/** The equipment and the cupboard are those of the kitchen it is cooked in. */
async function mealNow(input: Input) {
  const { env } = input;
  const { recipes } = await library(env);
  const saved = await savedMeal(input);
  const { household } = await getHousehold(env);
  const coming = household ? whoCounts(household, saved?.coming) : undefined;
  const isAtHome = !saved || saved.plan.kitchen === 'home';
  return {
    recipes: saved ? recipesForMeal(saved.plan, recipes) : recipes,
    facts: {
      equipment: saved
        ? await equipmentFor(env, saved.plan)
        : (await equipmentAtHome(env)).equipment,
      ...(isAtHome && (await cupboardAtHome(env, { household, coming }))),
      ...needsWithoutNames(household, coming),
    },
  };
}

export const askStep: Job<AssistantJobs['ask-step']> = async (input) => {
  const { recipes, facts } = await mealNow(input);
  const { recipe, step } = findStep(input.context.step, recipes);
  const answer = await askModel(input.env, input.model, {
    job: 'ask-step',
    text: input.text,
    facts: { recipe: forReadingOut(recipe, recipes), step, ...facts },
    shape: answerShape,
    judge: (given) => ({ ok: true, value: given.answer }),
  });
  return { answer };
};
