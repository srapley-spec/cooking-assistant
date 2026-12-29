/** Meals using what is in the freezer, which stays there, kept for them, until it is taken out. */
import { freeFor, isFor, shareSpare } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { keepFrozen } from '../store/freezer-kept.ts';
import { getFrozen } from '../store/freezer.ts';
import { keptAhead } from './frozen.ts';
import { claimsOn } from './shopping.ts';

const GONE = 'That is not free in the freezer any more. Load the list again.';

/** Keeps something for the meals named that still have some of a line to buy, in the order named. */
export async function useFrozen(
  env: Env,
  line: string,
  { plans, thing: id }: { plans: readonly string[]; thing: string },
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
    await keepFrozen(
      env,
      thing,
      shares.map((share) => ({ ...share, line, unit })),
    );
  }
}
