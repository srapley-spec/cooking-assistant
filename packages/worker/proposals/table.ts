import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { getHousehold } from '../store/household.ts';
import { getPlan } from '../store/plans.ts';
import type { Table } from './judge.ts';

/** One meal and the people it is for. */
export async function tableFor(env: Env, plan: string): Promise<Table> {
  const saved = await getPlan(env, plan);
  if (!saved) throw new ApiError('not-found', 'There is no such plan.');
  return { saved, household: (await getHousehold(env)).household };
}
