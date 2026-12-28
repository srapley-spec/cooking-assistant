import type { Household, Menu, SavedPlan } from '@cooking-assistant/core';
import { useCallback, useMemo, useState } from 'preact/hooks';
import { getHousehold } from '../api/household.ts';
import { getPlan } from '../api/plans.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { ApiFailure } from '../api/client.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { useServices, useStore } from '../services.ts';
import { draftOf, newDraft, type MealDraft } from './meal-draft.ts';
import { saveMeal } from './save-meal.ts';

export interface MenuData {
  menu: Menu;
  catalogue: Catalogue;
  /** Null when this device is signed out, or nobody has been added yet. */
  household: Household | null;
}

export interface MenuPage {
  state: Loaded<MenuData>;
  draft: MealDraft | null;
  change: (draft: MealDraft) => void;
  /** Set once the meal has been saved, or when it was opened from a saved plan. */
  plan: string | undefined;
  saving: boolean;
  problem: string | null;
  /** Saves the meal and goes on: to adjust it, or straight to the plan. */
  next: (to: 'adjust' | 'plan') => void;
  /** Planning a meal needs a sign-in; reading a menu does not. */
  needsSignIn: boolean;
}

interface Opened extends MenuData {
  saved: SavedPlan | undefined;
}

export function useMenuPage(menuId: string, planId: string | undefined): MenuPage {
  const { api, loadCatalogue, session } = useServices();
  const token = useStore(session.token);
  const [edited, setEdited] = useState<MealDraft | null>(null);
  const [latest, setLatest] = useState<SavedPlan | undefined>();
  const [wanted, setWanted] = useState(false);
  const signedIn = token !== null;

  const load = useCallback(async (): Promise<Opened> => {
    const [catalogue, household, saved] = await Promise.all([
      loadCatalogue(),
      signedIn ? getHousehold(api) : null,
      signedIn && planId !== undefined ? getPlan(api, planId) : undefined,
    ]);
    const menu = catalogue.menus[menuId];
    if (!menu) throw new ApiFailure('not-found', `There is no menu "${menuId}"`);
    return { menu, catalogue, household: household?.household ?? null, saved };
  }, [api, loadCatalogue, signedIn, menuId, planId]);
  const { state, reload } = useLoaded(load);

  // Someone else's change is shown in place of this one, as the message says.
  const startAgain = useCallback(() => {
    setEdited(null);
    setLatest(undefined);
    reload();
  }, [reload]);
  const { saving, problem, run } = useSaving(startAgain);

  const opened = state.kind === 'ready' ? state.value : undefined;
  const saved = latest ?? opened?.saved;
  const first = useMemo(() => {
    if (!opened) return null;
    const now = Date.now();
    return opened.saved ? draftOf(opened.saved, opened.menu, now) : newDraft(opened.menu, now);
  }, [opened]);
  const draft = edited ?? first;

  const next = (to: 'adjust' | 'plan'): void => {
    if (!signedIn) return setWanted(true);
    if (!opened || !draft) return;
    const { menu, catalogue } = opened;
    void run(async () => {
      const meal = { menu, draft, recipes: catalogue.recipes, saved };
      const { plan } = await saveMeal(api, meal, setLatest);
      location.assign(
        to === 'adjust'
          ? withQuery(ROUTES.adjust, { plan: plan.id })
          : withQuery(ROUTES.plan, { id: plan.id }),
      );
    });
  };

  return {
    state,
    draft,
    change: setEdited,
    plan: saved?.plan.id,
    saving,
    problem,
    next,
    needsSignIn: wanted && !signedIn,
  };
}
