/** Meals using what is in the cupboard. A person looks first: the list says what was seen, not what is left. */
import {
  cupboardFor,
  isInHouse,
  type CupboardFind,
  type Eating,
  type ShoppingLine,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import { currentCupboard } from '../data/cupboard.ts';
import type { Env } from '../env.ts';
import { listPlans } from '../store/plans.ts';
import { setInHouse } from '../store/shopping.ts';
import { today } from './ahead.ts';
import { whoEats } from './eating.ts';
import { claimsOn } from './shopping.ts';
import { refuseUnchecked } from './suited.ts';

const NOT_LISTED = 'The cupboard list does not have that for this meal. Load the list again.';

type Finds = (line: ShoppingLine, plans: readonly string[]) => CupboardFind | null;

/** Finds what was seen in the cupboard for any line of these meals' shopping. */
export async function findsInCupboard(
  env: Env,
  eating: (plans: readonly string[]) => readonly Eating[],
): Promise<Finds> {
  const cupboard = await currentCupboard(env);
  if (!cupboard) return () => null;
  return (line, plans) => cupboardFor(line, cupboard, { today: today(), meals: eating(plans) });
}

/** Somebody looked and it is there, so the meals named that still need it have it. */
export async function useCupboard(
  env: Env,
  planIds: readonly string[],
  lineId: string,
  checked: readonly string[] = [],
): Promise<void> {
  const claims = (await claimsOn(env, planIds, lineId)).filter(({ line }) => !isInHouse(line));
  const [first] = claims;
  if (!first) return;
  const plans = claims.map(({ plan }) => plan);
  const finds = await findsInCupboard(env, await whoEats(env, await listPlans(env)));
  const found = finds(first.line, plans);
  if (!found) throw new ApiError('conflict', NOT_LISTED);
  refuseUnchecked(found.checks ?? [], checked);
  await setInHouse(
    env,
    plans.map((plan) => ({ plan, line: lineId })),
  );
}
