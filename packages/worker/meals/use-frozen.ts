/** Meals using what is in the freezer, which stays there, kept for them, until it is taken out. */
import {
  checksFor,
  freeFor,
  isFor,
  shareSpare,
  type StoredFrozenThing,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { keepFrozen } from '../store/freezer-kept.ts';
import { getFrozen } from '../store/freezer.ts';
import { listPlans } from '../store/plans.ts';
import { whoEats } from './eating.ts';
import { keptAhead } from './frozen.ts';
import { claimsOn } from './shopping.ts';

const UNSUITED = 'Somebody eating cannot have that. Load the list again.';
const UNCHECKED = 'Somebody has to read the packet first. Load the list again.';
const GONE = 'That is not free in the freezer any more. Load the list again.';

interface Wanted {
  plans: readonly string[];
  thing: string;
  /** What a person says they have read the packet for. */
  checked?: readonly string[] | undefined;
}

/** Refuses what somebody at these meals cannot have, or what nobody has checked for them. */
async function refuseUnsuited(
  env: Env,
  thing: StoredFrozenThing,
  { plans, checked }: { plans: readonly string[]; checked: readonly string[] },
): Promise<void> {
  const eating = await whoEats(env, await listPlans(env));
  const checks = checksFor(thing, eating(plans));
  if (!checks) throw new ApiError('conflict', UNSUITED);
  if (checks.some(({ term }) => !checked.includes(term))) throw new ApiError('conflict', UNCHECKED);
}

/** Keeps something for the meals named that still have some of a line to buy, in the order named. */
export async function useFrozen(
  env: Env,
  line: string,
  { plans, thing: id, checked = [] }: Wanted,
): Promise<void> {
  const [thing, ahead, claims] = await Promise.all([
    getFrozen(env, id),
    keptAhead(env),
    claimsOn(env, plans, line),
  ]);
  const [first] = claims;
  if (!thing || !first || !isFor(first.line, thing)) throw new ApiError('conflict', GONE);
  const free = freeFor(
    first.line,
    thing,
    ahead.map(({ kept }) => kept),
  );
  if (free === 0) throw new ApiError('conflict', GONE);
  // Nobody can say how much of "1 big bag" one meal takes, so all who still need some keep it.
  const shares =
    free === 'all'
      ? claims.flatMap((claim) =>
          shareSpare({ quantity: null }, [claim]).map(({ plan }) => ({ plan, quantity: null })),
        )
      : shareSpare({ quantity: free }, claims);
  const unit = first.line.unit ?? null;
  if (shares.length > 0) {
    await refuseUnsuited(env, thing, { plans: shares.map(({ plan }) => plan), checked });
    await keepFrozen(
      env,
      thing,
      shares.map((share) => ({ ...share, line, unit })),
    );
  }
}
