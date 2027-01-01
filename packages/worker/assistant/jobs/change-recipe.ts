/** Changes a saved recipe for good: "use less sugar". */
import { flatten, resolveRecipe, usedIn, valueAt, type Problem } from '@cooking-assistant/core';
import * as z from 'zod';
import { ApiError } from '../../api/api-error.ts';
import { library, type Library } from '../../data/library.ts';
import { asText, inTurn } from '../../proposals/judge.ts';
import { showProposals } from '../../proposals/show.ts';
import { addProposals, settleProposals, waitingFor } from '../../store/proposals.ts';
import type { NewProposal, StoredProposal } from '../../store/proposals.ts';
import { askModel } from '../ask.ts';
import { judgeChanges, valueChanges } from '../changes.ts';
import { cupboardAtHome } from '../cupboard.ts';
import { whoIsEating } from '../eating.ts';
import { equipmentAtHome, feedbackAbout } from '../facts.ts';
import type { Job } from '../job.ts';
import { RECIPE_FORMAT } from '../recipe-format.ts';

const answerShape = z.object({ changes: valueChanges, answer: z.string().optional() });

/** The recipe, then every recipe inside it. */
function withParts({ recipes }: Library, id: string) {
  const resolution = Object.hasOwn(recipes, id) ? resolveRecipe(id, recipes) : undefined;
  if (!resolution?.ok) throw new ApiError('not-found', 'There is no such recipe.');
  const ids = new Set(flatten(resolution.resolved).map(({ recipe }) => recipe.id));
  return [id, ...[...ids].filter((one) => one !== id)].flatMap((one) => recipes[one] ?? []);
}

/** Changes that this job suggested here before, and that are still waiting. */
const fromHere = (waiting: StoredProposal[], recipe: string) =>
  waiting.filter(({ change }) => change.kind === 'recipe' && change.askedOf === recipe);

const whatWasSuggested = ({ change, reason }: StoredProposal) =>
  'path' in change
    ? [{ recipe: change.recipe, path: change.path, value: change.value, reason }]
    : [];

/**
 * A change that starts from what another one left would be out of date before anybody read it,
 * because the recipe does not say that yet.
 */
function changedTwice(added: NewProposal[], { recipes }: Library): Problem[] {
  return added.flatMap(({ change, was }, index) => {
    if (!('path' in change)) return [];
    const written = valueAt(recipes[change.recipe] ?? {}, change.path);
    if (asText(written) === was) return [];
    const message = 'is changed by an earlier change too: change each place once';
    return [{ path: `changes/${index}`, message }];
  });
}

export const changeRecipe: Job<{ recipe: string }> = async ({ env, model, text, context }) => {
  const books = await library(env);
  const recipes = withParts(books, context.recipe);
  const inside = new Set(recipes.map(({ id }) => id));
  const uses = usedIn(books);
  const earlier = fromHere(await waitingFor(env, context.recipe), context.recipe);
  const eating = await whoIsEating(env, undefined);
  const { household } = eating;
  const { proposals, answer } = await askModel(env, model, {
    job: 'change-recipe',
    text,
    facts: {
      recipes,
      usedElsewhere: [...inside].filter((id) => uses[id]?.recipes.some((one) => !inside.has(one))),
      suggested: earlier.flatMap(whatWasSuggested),
      recipeFormat: RECIPE_FORMAT,
      ...(await equipmentAtHome(env)),
      ...(await cupboardAtHome(env, eating)),
      feedback: await feedbackAbout(env, recipes, household),
    },
    shape: answerShape,
    judge(given) {
      const judge = inTurn(books);
      const judged = judgeChanges(
        given.changes,
        (change) =>
          inside.has(change.recipe)
            ? judge(change)
            : { ok: false, errors: [{ path: 'recipe', message: 'is not in this recipe' }] },
        (change) => ({ kind: 'recipe', askedOf: context.recipe, ...change }),
        model.isExample,
      );
      if (!judged.ok) return judged;
      const errors = changedTwice(judged.value, books);
      if (errors.length > 0) return { ok: false, errors };
      return { ok: true, value: { proposals: judged.value, answer: given.answer } };
    },
  });
  const stored = await addProposals(env, proposals);
  if (stored.length > 0) {
    await settleProposals(
      env,
      earlier.map(({ id }) => id),
      'rejected',
    );
  }
  return { proposals: await showProposals(env, stored), ...(answer && { answer }) };
};
