/** Checks a change and keeps it for a person to accept. The assistants' only way to change data. */
import { ApiError } from '../api/api-error.ts';
import { cookedMeal, requireTarget } from '../cooks/meal.ts';
import { library, type Library } from '../data/library.ts';
import type { Env } from '../env.ts';
import { addProposals, type StoredProposal } from '../store/proposals.ts';
import { describeFeedback } from './describe-people.ts';
import { describeFaces, toFill } from './faces.ts';
import { judgeMealChange, judgeRecipeChange } from './judge.ts';
import { tableFor } from './table.ts';
import type { FacesChange, FeedbackChange, MealChange, Origin, RecipeChange } from './types.ts';

type Proposable = MealChange | RecipeChange | FeedbackChange;

async function judgeFeedback(env: Env, change: FeedbackChange, books: Library) {
  const meal = await cookedMeal(env, change.cook);
  if (change.target) requireTarget(meal, change.target);
  return { ok: true as const, was: null, shown: describeFeedback(change, books.recipes) };
}

async function judge(env: Env, change: Proposable) {
  const books = await library(env);
  if (change.kind === 'feedback') return judgeFeedback(env, change, books);
  return change.kind === 'recipe'
    ? judgeRecipeChange(change, books)
    : judgeMealChange(change, books, await tableFor(env, change.plan));
}

export async function propose(
  env: Env,
  change: Proposable,
  origin: Origin,
): Promise<StoredProposal[]> {
  const judged = await judge(env, change);
  if (!judged.ok) {
    throw new ApiError('invalid', 'This change is not safe or does not fit.', judged.errors);
  }
  return addProposals(env, [{ ...origin, change, was: judged.was, shown: judged.shown }]);
}

/** Nothing in a recipe is judged here: it is about people, and only fills what is empty. */
export async function proposeFaces(
  env: Env,
  asked: FacesChange,
  origin: Origin,
): Promise<StoredProposal[]> {
  const change = await toFill(env, asked);
  return addProposals(env, [{ ...origin, change, was: null, shown: describeFaces(change) }]);
}
