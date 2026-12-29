/** Which meal a plan or a cook belongs to, so that any screen of a meal can lead to the others. */
import type { ListedPlan, MealCook, MealPlace, Plan } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import { nameOf } from '../cooks/meal.ts';
import { recordedCook } from '../cooks/recorded.ts';
import { copiedLibrary } from '../data/library.ts';
import type { Env } from '../env.ts';
import {
  cookObject,
  cookOfPlan,
  cooksOfPlans,
  cookStatus,
  type CookStatus,
} from '../store/cooks.ts';
import { getPlan, listPlans } from '../store/plans.ts';
import { requirePlan } from './plans.ts';

async function toMealCook(env: Env, cook: CookStatus | null): Promise<MealCook | null> {
  if (!cook || cook.status === 'prepared') return null;
  if (cook.status === 'finished') return { id: cook.id, state: 'finished' };
  const state = await cookObject(env, cook.id).state();
  // Not there in the moment between a cook being listed and being started.
  if (!state.ok) return null;
  return { id: cook.id, state: state.value.prepOnly ? 'prep' : 'cooking' };
}

/** Every plan, with how far its meal has got. */
export async function plansWithCooks(env: Env): Promise<ListedPlan[]> {
  const [plans, cooks] = await Promise.all([listPlans(env), cooksOfPlans(env)]);
  return Promise.all(
    plans.map(async (saved) => ({
      ...saved,
      cook: await toMealCook(env, cooks.get(saved.plan.id) ?? null),
    })),
  );
}

const placed = (
  plan: Plan | null,
  menus: Parameters<typeof nameOf>[1],
  cook: MealCook | null,
): MealPlace => ({
  plan: plan?.id ?? null,
  menu: plan?.menu ?? null,
  name: nameOf(plan, menus) ?? '',
  date: plan?.date ?? null,
  cook,
});

export async function placeOfPlan(env: Env, id: string): Promise<MealPlace> {
  const { plan } = await requirePlan(env, id);
  const { menus } = await copiedLibrary(env);
  const cook = await toMealCook(env, await cookOfPlan(env, id));
  return placed(plan, menus, cook);
}

/** A meal written up without being cooked in the app has a record, and no plan. */
async function placeOfRecord(env: Env, id: string): Promise<MealPlace> {
  const record = await recordedCook(env, id);
  if (!record) throw new ApiError('not-found', 'There is no such cook.');
  const { menus } = await copiedLibrary(env);
  return {
    ...{ plan: null, menu: record.menu ?? null, date: record.date },
    ...{ name: nameOf(record, menus) ?? '', cook: { id, state: 'finished' } },
  };
}

export async function placeOfCook(env: Env, id: string): Promise<MealPlace> {
  const found = await cookStatus(env, id);
  if (!found) return placeOfRecord(env, id);
  const saved = found.plan === null ? null : await getPlan(env, found.plan);
  const plan = saved?.plan ?? null;
  const { menus } = await copiedLibrary(env);
  const cook = await toMealCook(env, found);
  return placed(plan, menus, cook);
}
