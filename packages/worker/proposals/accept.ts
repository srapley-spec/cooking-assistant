/** Makes a change that a person has said yes to, after checking it again as things are now. */
import { withChecksStillTrue } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import { toFiles } from '../data/documents.ts';
import { library } from '../data/library.ts';
import { save } from '../data/save.ts';
import type { Env } from '../env.ts';
import { addFeedback } from '../store/feedback.ts';
import { addPreference } from '../store/household.ts';
import { savePlan } from '../meals/plans.ts';
import { settleProposals, type StoredProposal } from '../store/proposals.ts';
import { inTurn, judgeMealChange, withAdaptation, type Judgement } from './judge.ts';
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

type Agreed = Pick<StoredProposal, 'was'> & { change: RecipeChange };

/**
 * One commit, so that either every change is made or none is. The reasons stay here: they can
 * repeat something private, and a commit message is public.
 */
const changeRecipes = (env: Env, agreed: Agreed[], by: string) =>
  save(env, by, (books) => {
    const judge = inTurn(books);
    const after = agreed.map(({ change, was }) => stillGood(judge(change), was).after);
    const changed = [...new Map(after.map((recipe) => [recipe.id, recipe])).values()];
    return {
      summary: `Change recipe: ${changed.map(({ name }) => name).join(', ')}`,
      files: toFiles(
        books,
        'recipes',
        changed.map((recipe) => withChecksStillTrue(books.recipes[recipe.id], recipe)),
      ),
    };
  });

const requireWaiting = ({ status }: StoredProposal) => {
  if (status !== 'waiting') throw new ApiError('conflict', 'This has already been answered.');
};

/** Makes several changes to recipes together, all or none. */
export async function acceptTogether(
  env: Env,
  proposals: StoredProposal[],
  by: string,
): Promise<void> {
  proposals.forEach(requireWaiting);
  const agreed = proposals.flatMap(({ change, was }) =>
    change.kind === 'recipe' ? [{ change, was }] : [],
  );
  if (agreed.length < proposals.length) {
    throw new ApiError('invalid', 'Only changes to recipes can be accepted together.');
  }
  await changeRecipes(env, agreed, by);
  await settleProposals(
    env,
    proposals.map(({ id }) => id),
    'accepted',
  );
}

export async function acceptProposal(
  env: Env,
  proposal: StoredProposal,
  by: string,
): Promise<void> {
  const { change, id } = proposal;
  requireWaiting(proposal);
  switch (change.kind) {
    case 'meal':
      await changeMeal(env, change, proposal);
      break;
    case 'recipe':
      await changeRecipes(env, [{ change, was: proposal.was }], by);
      break;
    case 'preference':
      await addPreference(env, change.preference);
      break;
    case 'feedback':
      await addFeedback(env, { ...change, id });
      break;
  }
  await settleProposals(env, [id], 'accepted');
}
