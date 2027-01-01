/** A set of changes to one saved recipe and its parts, whichever assistant suggests them. */
import {
  flatten,
  resolveRecipe,
  valueAt,
  type Problem,
  type Recipe,
} from '@cooking-assistant/core';
import type * as z from 'zod';
import { ApiError } from '../api/api-error.ts';
import type { Judged } from '../assistant/ask.ts';
import { judgeChanges, type valueChanges } from '../assistant/changes.ts';
import type { Library } from '../data/library.ts';
import type { Env } from '../env.ts';
import {
  addProposals,
  settleProposals,
  waitingFor,
  type NewProposal,
  type StoredProposal,
} from '../store/proposals.ts';
import { asText, inTurn } from './judge.ts';
import type { Origin } from './types.ts';

/** The recipe, then every recipe inside it. */
export function withParts({ recipes }: Library, id: string): Recipe[] {
  const resolution = Object.hasOwn(recipes, id) ? resolveRecipe(id, recipes) : undefined;
  if (!resolution?.ok) throw new ApiError('not-found', 'There is no such recipe.');
  const ids = new Set(flatten(resolution.resolved).map(({ recipe }) => recipe.id));
  return [id, ...[...ids].filter((one) => one !== id)].flatMap((one) => recipes[one] ?? []);
}

/** The set suggested for this recipe before, where it is still waiting. */
export const suggestedFor = async (env: Env, recipe: string): Promise<StoredProposal[]> =>
  (await waitingFor(env, recipe)).filter(
    ({ change }) => change.kind === 'recipe' && change.askedOf === recipe,
  );

export const whatWasSuggested = ({ change, reason }: StoredProposal) =>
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

interface AskedOf {
  /** The recipe the changes were asked for on. Each can be to it or to a part of it. */
  recipe: string;
  /** The cook they came out of, if one did. */
  cook?: string | undefined;
  books: Library;
  origin: Omit<Origin, 'reason'>;
}

/** All of them, or everything that is wrong with any of them. */
export function judgeTogether(
  changes: z.infer<typeof valueChanges>,
  { recipe, cook, books, origin }: AskedOf,
): Judged<NewProposal[]> {
  const inside = new Set(withParts(books, recipe).map(({ id }) => id));
  const judge = inTurn(books);
  const judged = judgeChanges(
    changes,
    (change) =>
      inside.has(change.recipe)
        ? judge(change)
        : { ok: false, errors: [{ path: 'recipe', message: 'is not in this recipe' }] },
    (change) => ({ kind: 'recipe', askedOf: recipe, cook, ...change }),
    origin,
  );
  if (!judged.ok) return judged;
  const errors = changedTwice(judged.value, books);
  return errors.length > 0 ? { ok: false, errors } : judged;
}

/** Keeps the set for a person to accept, in place of the one before it. An empty set changes nothing. */
export async function suggestInstead(
  env: Env,
  recipe: string,
  added: NewProposal[],
): Promise<StoredProposal[]> {
  const earlier = await suggestedFor(env, recipe);
  const stored = await addProposals(env, added);
  if (stored.length > 0) {
    await settleProposals(
      env,
      earlier.map(({ id }) => id),
      'rejected',
    );
  }
  return stored;
}
