/** Proposals as the screens see them, saying which no longer fit what they would change. */
import {
  valueAt,
  type Proposal,
  type ProposalStatus,
  type RecipeMap,
} from '@cooking-assistant/core';
import { library } from '../data/library.ts';
import type { Env } from '../env.ts';
import { getPlan } from '../store/plans.ts';
import type { StoredProposal } from '../store/proposals.ts';
import { cautionsFor } from './cautions.ts';
import { asText, recipesForMeal } from './judge.ts';

function toProposal(stored: StoredProposal, status: ProposalStatus, written: RecipeMap): Proposal {
  const { id, change, shown, reason, from, at, isExample } = stored;
  const cautions = status === 'waiting' ? cautionsFor(change, written) : [];
  const common = { id, status, kind: change.kind, ...shown, reason, from, at };
  return {
    ...common,
    ...(change.kind === 'meal' && { plan: change.plan }),
    ...('cook' in change && change.cook && { cook: change.cook }),
    ...(change.kind === 'feedback' && { by: change.by }),
    ...('path' in change && {
      change: { recipe: change.recipe, path: change.path, value: change.value },
    }),
    ...(cautions.length > 0 && { cautions }),
    ...(isExample && { example: true }),
  };
}

/** The recipes a proposal is about, as they are now: for its meal, or as written. */
async function recipesFor(env: Env, { change }: StoredProposal, written: RecipeMap) {
  if (change.kind !== 'meal') return written;
  const saved = await getPlan(env, change.plan);
  return saved ? recipesForMeal(saved.plan, written) : {};
}

async function statusNow(env: Env, stored: StoredProposal, written: RecipeMap) {
  const { change, status, was } = stored;
  if (status !== 'waiting' || !('path' in change)) return status;
  const recipe = (await recipesFor(env, stored, written))[change.recipe];
  return recipe && asText(valueAt(recipe, change.path)) === was ? status : 'out-of-date';
}

export async function showProposals(env: Env, stored: StoredProposal[]): Promise<Proposal[]> {
  const isAboutRecipes = stored.some(
    ({ status, change }) => status === 'waiting' && 'path' in change,
  );
  const written = isAboutRecipes ? (await library(env)).recipes : {};
  return Promise.all(
    stored.map(async (one) => toProposal(one, await statusNow(env, one, written), written)),
  );
}
