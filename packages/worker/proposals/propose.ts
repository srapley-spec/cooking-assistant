/** Checks a change and keeps it for a person to accept. The assistants' only way to change data. */
import { ApiError } from '../api/api-error.ts';
import { library } from '../data/library.ts';
import type { Env } from '../env.ts';
import { addProposals, type StoredProposal } from '../store/proposals.ts';
import { judgeMealChange, judgeRecipeChange } from './judge.ts';
import { tableFor } from './table.ts';
import type { MealChange, Origin, RecipeChange } from './types.ts';

async function judge(env: Env, change: MealChange | RecipeChange) {
  const books = await library(env);
  return change.kind === 'recipe'
    ? judgeRecipeChange(change, books)
    : judgeMealChange(change, books, await tableFor(env, change.plan));
}

export async function propose(
  env: Env,
  change: MealChange | RecipeChange,
  origin: Origin,
): Promise<StoredProposal[]> {
  const judged = await judge(env, change);
  if (!judged.ok) {
    throw new ApiError('invalid', 'This change is not safe or does not fit.', judged.errors);
  }
  return addProposals(env, [{ ...origin, change, was: judged.was, shown: judged.shown }]);
}
