/** Makes a change that a person has said yes to, after checking it again as things are now. */
import {
  asNewRecipe,
  flatten,
  resolveRecipe,
  type Recipe,
  type RecipeMap,
  withChecksStillTrue,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import { today } from '../assistant/new-recipes.ts';
import { isSame, recipeChange, toFiles } from '../data/documents.ts';
import { library, type Library } from '../data/library.ts';
import { save } from '../data/save.ts';
import { asUntested } from '../data/untested.ts';
import type { Env } from '../env.ts';
import { addFeedback } from '../store/feedback.ts';
import { addPreference } from '../store/household.ts';
import { savePlan } from '../meals/plans.ts';
import { settleProposals, type StoredProposal } from '../store/proposals.ts';
import { giveFaces } from './faces.ts';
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
 * The recipes as these changes leave them, each judged again after the ones before it. What a person
 * checked in the packets is kept only where it is still true.
 */
function changedBy(agreed: Agreed[], books: Library): Recipe[] {
  const judge = inTurn(books);
  const after = agreed.map(({ change, was }) => stillGood(judge(change), was).after);
  const changed = [...new Map(after.map((recipe) => [recipe.id, recipe])).values()];
  return changed.map((recipe) => withChecksStillTrue(books.recipes[recipe.id], recipe));
}

/**
 * One commit, so that either every change is made or none is. The reasons stay here: they can
 * repeat something private, and a commit message is public.
 */
const changeRecipes = (env: Env, agreed: Agreed[]) =>
  save(env, (books) => {
    const changed = changedBy(agreed, books);
    return {
      summary: `Change recipe: ${changed.map(({ name }) => name).join(', ')}`,
      files: toFiles(books, 'recipes', changed),
    };
  });

const requireWaiting = ({ status }: StoredProposal) => {
  if (status !== 'waiting') throw new ApiError('conflict', 'This has already been answered.');
};

/** What it was made from is kept, and today's date puts it among the newest. */
const madeFrom = (original: Recipe | undefined, { source, ...recipe }: Recipe): Recipe => ({
  ...recipe,
  source: {
    ...source,
    captured: today(),
    ...(original && {
      note: [source.note, `Changed from ${original.name}.`].filter(Boolean).join(' '),
    }),
  },
});

/** A change to anything else would be marked as accepted and saved nowhere. */
function requireInside(id: string, recipes: RecipeMap, changed: string[]): void {
  const resolution = resolveRecipe(id, recipes);
  if (!resolution.ok) throw new ApiError('not-found', 'There is no such recipe.');
  const inside = flatten(resolution.resolved).map(({ recipe }) => recipe.id);
  if (changed.some((one) => !inside.includes(one))) {
    throw new ApiError('invalid', 'One of these changes is not to this recipe or a part of it.');
  }
}

export interface NewRecipe {
  /** The recipe that was open. The changes can be to its parts. */
  recipe: string;
  /** What the person calls the new one. */
  name: string;
}

async function addChanged(env: Env, agreed: Agreed[], { recipe, name }: NewRecipe) {
  let id = '';
  const commit = await save(env, (books) => {
    const { recipes } = books;
    if (Object.values(recipes).some((one) => isSame(one.name, name))) {
      throw new ApiError('conflict', 'There is already a recipe with that name.', [
        { path: 'name', message: 'is the name of a recipe there is already' },
      ]);
    }
    const after = Object.fromEntries(changedBy(agreed, books).map((one) => [one.id, one]));
    const changed = { ...recipes, ...after };
    requireInside(recipe, changed, Object.keys(after));
    const [added, ...parts] = asNewRecipe(recipe, { stored: recipes, changed }, name);
    if (!added) throw new ApiError('not-found', 'There is no such recipe.');
    ({ id } = added);
    const sent = [
      madeFrom(recipes[recipe], added),
      ...parts.map((part) => madeFrom(undefined, part)),
    ];
    return recipeChange(
      books,
      sent.map((one) => ({ at: '', recipe: asUntested(one) })),
      'new',
    );
  });
  return { id, commit };
}

const idsOf = (proposals: StoredProposal[]) => proposals.map(({ id }) => id);

function requireRecipeChanges(proposals: StoredProposal[]): Agreed[] {
  proposals.forEach(requireWaiting);
  const agreed = proposals.flatMap(({ change, was }) =>
    change.kind === 'recipe' ? [{ change, was }] : [],
  );
  if (agreed.length < proposals.length) {
    throw new ApiError('invalid', 'Only changes to recipes can be accepted together.');
  }
  return agreed;
}

/** Makes several changes to recipes together, all or none. */
export async function acceptTogether(env: Env, proposals: StoredProposal[]): Promise<void> {
  await changeRecipes(env, requireRecipeChanges(proposals));
  await settleProposals(env, idsOf(proposals), 'accepted');
}

/** Saves the recipe as the changes would leave it as a new one. Every stored recipe stays as it is. */
export async function acceptAsNew(
  env: Env,
  proposals: StoredProposal[],
  wanted: NewRecipe,
): Promise<{ id: string; commit: string }> {
  const added = await addChanged(env, requireRecipeChanges(proposals), wanted);
  await settleProposals(env, idsOf(proposals), 'accepted');
  return added;
}

export async function acceptProposal(env: Env, proposal: StoredProposal): Promise<void> {
  const { change, id } = proposal;
  requireWaiting(proposal);
  switch (change.kind) {
    case 'meal':
      await changeMeal(env, change, proposal);
      break;
    case 'recipe':
      await changeRecipes(env, [{ change, was: proposal.was }]);
      break;
    case 'preference':
      await addPreference(env, change.preference);
      break;
    case 'faces':
      await giveFaces(env, change);
      break;
    case 'feedback':
      await addFeedback(env, { ...change, id });
      break;
  }
  await settleProposals(env, [id], 'accepted');
}
