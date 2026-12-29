/** What was cooked: the running cook's own record joined to the plan it was started from. */
import type { Plan, Target } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { unwrap } from '../live/outcome.ts';
import type { CookHistory } from '../live/record.ts';
import { cookExists, cookObject } from '../store/cooks.ts';
import { getPlan } from '../store/plans.ts';

export interface CookedMeal {
  history: CookHistory;
  /** Null for the invented example, or if the plan has been deleted since. */
  plan: Plan | null;
  /** Every dish and part that was cooked. */
  recipeIds: string[];
}

/** What a planned meal is called: its own name, or its menu's. */
export const nameOf = (plan: Plan | null, menus: Readonly<Record<string, { name: string }>>) =>
  plan?.name ?? menus[plan?.menu ?? '']?.name;

export async function cookedMeal(env: Env, cook: string): Promise<CookedMeal> {
  if (!(await cookExists(env, cook))) throw new ApiError('not-found', 'There is no such cook.');
  const history = unwrap(await cookObject(env, cook).history());
  const saved = history.plan ? await getPlan(env, history.plan) : null;
  // A step is named by the recipes it was reached through: dish/part/step.
  const recipeIds = [...history.prep, ...history.steps]
    .filter(({ recipeId }) => recipeId !== null)
    .flatMap(({ id, recipeId }) => [...id.split('/').slice(0, -1), recipeId ?? '']);
  return { history, plan: saved?.plan ?? null, recipeIds: [...new Set(recipeIds)] };
}

/** The dishes, in the order of the meal. Without a plan, in the order they were started. */
export const dishesOf = ({ plan, recipeIds, history }: CookedMeal): string[] => [
  ...new Set(
    plan
      ? plan.courses.flatMap(({ dishes }) => dishes)
      : history.steps
          .map(({ id }) => id.split('/')[0] ?? '')
          .filter((id) => recipeIds.includes(id)),
  ),
];

/** Everything about this cook that feedback, a heart or a photo can be about. */
export const targetsOf = ({ history, plan, recipeIds }: CookedMeal): Target[] => [
  ...(plan?.menu ? [{ level: 'menu' as const, id: plan.menu }] : []),
  ...(plan?.courses ?? []).map(({ id }) => ({ level: 'course' as const, id })),
  ...recipeIds.map((id) => ({ level: 'recipe' as const, id })),
  ...[...history.prep, ...history.steps].map(({ id }) => ({ level: 'step' as const, id })),
];

export function requireTarget(meal: CookedMeal, target: Target): void {
  if (targetsOf(meal).some(({ level, id }) => level === target.level && id === target.id)) return;
  throw new ApiError('invalid', 'That is not part of this cook.', [
    { path: 'target', message: 'is not part of this cook' },
  ]);
}
