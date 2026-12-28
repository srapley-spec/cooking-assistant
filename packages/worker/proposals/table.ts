import type { Env } from '../env.ts';
import { requirePlan } from '../meals/plans.ts';
import { getHousehold } from '../store/household.ts';
import type { Table } from './judge.ts';

/** One meal and the people it is for. */
export async function tableFor(env: Env, plan: string): Promise<Table> {
  return { saved: await requirePlan(env, plan), household: (await getHousehold(env)).household };
}
