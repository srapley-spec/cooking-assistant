/** Makes a change that a person has said yes to, after checking it again as things are now. */
import { ApiError } from '../api/api-error.ts';
import { toFiles } from '../data/documents.ts';
import { library } from '../data/library.ts';
import { save } from '../data/save.ts';
import type { Env } from '../env.ts';
import { addFeedback } from '../store/feedback.ts';
import { addPreference } from '../store/household.ts';
import { savePlan } from '../meals/plans.ts';
import { settleProposal, type StoredProposal } from '../store/proposals.ts';
import { judgeMealChange, judgeRecipeChange, withAdaptation, type Judgement } from './judge.ts';
import { tableFor } from './table.ts';
import type { MealChange, RecipeChange } from './types.ts';

/** The judgement if the change may still be made; otherwise says why not. */
function stillGood(judged: Judgement, was: string | null) {
  if (!judged.ok) {
    throw new ApiError('invalid', 'This change is not safe or does not fit.', judged.errors);
  }
  if (judged.was !== was) {
    throw new ApiError('conflict', 'This has changed since it was proposed. Ask again.');
  }
  return judged;
}

async function changeMeal(env: Env, change: MealChange, { was, reason }: StoredProposal) {
  const table = await tableFor(env, change.plan);
  stillGood(judgeMealChange(change, await library(env), table), was);
  await savePlan(env, withAdaptation(table.saved.plan, change, reason), table.saved.revision);
}

/** The reason stays here: it can repeat something private, and a commit message is public. */
const changeRecipe = (env: Env, change: RecipeChange, { was }: StoredProposal, by: string) =>
  save(env, by, (books) => {
    const { after } = stillGood(judgeRecipeChange(change, books), was);
    return {
      summary: `Change recipe: ${after.name}`,
      files: toFiles(books, 'recipes', [after]),
    };
  });

export async function acceptProposal(
  env: Env,
  proposal: StoredProposal,
  by: string,
): Promise<void> {
  const { change, id } = proposal;
  if (proposal.status !== 'waiting') {
    throw new ApiError('conflict', 'This has already been answered.');
  }
  switch (change.kind) {
    case 'meal':
      await changeMeal(env, change, proposal);
      break;
    case 'recipe':
      await changeRecipe(env, change, proposal, by);
      break;
    case 'preference':
      await addPreference(env, change.preference);
      break;
    case 'feedback':
      await addFeedback(env, { ...change, id });
      break;
  }
  await settleProposal(env, id, 'accepted');
}
