import type { Coming, RecipeMap, SavedPlan } from '@cooking-assistant/core';
import type { ApiClient } from '../api/client.ts';
import { createPlan, saveComing, savePlan } from '../api/plans.ts';
import { toPlan, type MealDraft } from './meal-draft.ts';
import type { MealSource } from './meal-source.ts';

export interface MealToSave {
  menu: MealSource;
  draft: MealDraft;
  recipes: RecipeMap;
  saved: SavedPlan | undefined;
}

type Asker = Pick<ApiClient, 'ask'>;

/** Who is coming is only worth telling the server when it can look somebody up. */
const isNamed = (coming: Coming | null): coming is Coming =>
  coming !== null && coming.ids.length > 0;

/**
 * Saves the plan, then who is coming, which counts every split choice again. When nobody is named
 * any more that is cleared first, so that it cannot count over choices made by hand.
 *
 * `onSaved` hears of each part as it lands: if the second fails, trying again must not make a
 * second plan.
 */
export async function saveMeal(
  api: Asker,
  { menu, draft, recipes, saved }: MealToSave,
  onSaved: (saved: SavedPlan) => void,
): Promise<SavedPlan> {
  const { coming } = draft;
  let latest = saved;
  const keep = (next: SavedPlan): SavedPlan => {
    latest = next;
    onSaved(next);
    return next;
  };

  if (latest && isNamed(latest.coming) && !isNamed(coming)) {
    const nobody = { ids: [], others: draft.headCount };
    const { revision, plan } = latest;
    keep(await saveComing(api, plan.id, { revision, coming: nobody }));
  }
  const plan = toPlan(menu, draft, recipes, latest?.plan);
  const written = keep(
    latest
      ? await savePlan(api, { revision: latest.revision, plan: { ...plan, id: latest.plan.id } })
      : await createPlan(api, plan),
  );
  if (!isNamed(coming)) return written;
  return keep(await saveComing(api, written.plan.id, { revision: written.revision, coming }));
}
