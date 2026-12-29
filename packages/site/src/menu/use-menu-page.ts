import type { Household, Menu, SavedPlan } from '@cooking-assistant/core';
import { useCallback, useMemo, useState } from 'preact/hooks';
import { peopleList } from '../api/private-lists.ts';
import { getPlan } from '../api/plans.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { ApiFailure } from '../api/client.ts';
import { useLoaded, type Loaded, type Loading } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { useServices, useStore } from '../services.ts';
import { draftOf, missingFrom, newDraft, type MealDraft } from './meal-draft.ts';
import { saveMeal } from './save-meal.ts';
import { countNamed, onlyListed, type Counted } from './who-is-coming.ts';

export interface MenuData {
  menu: Menu;
  catalogue: Catalogue;
  /** Null when this device is signed out, or nobody has been added yet. */
  household: Household | null;
}

/** A menu with the meal being made of it. */
export interface OpenMenu extends MenuData {
  draft: MealDraft;
  /** What the people named add up to, or null while it is only a number. */
  counted: Counted | null;
  /** What has to be chosen before it can be planned, or null when nothing is. */
  missing: string | null;
}

export interface MenuPage {
  state: Loaded<OpenMenu>;
  signedIn: boolean;
  change: (draft: MealDraft) => void;
  /** Set once the meal has been saved, or when it was opened from a saved plan. */
  plan: string | undefined;
  saving: boolean;
  problem: string | null;
  /** Saves the meal and goes on: to adjust it, or straight to the plan. */
  next: (to: 'adjust' | 'plan') => void;
  /** Planning a meal needs a sign-in, and so does opening one already planned. A menu does not. */
  needsSignIn: boolean;
}

interface Opened extends MenuData {
  saved: SavedPlan | undefined;
}

/**
 * Read before signing in, so the saved meal is not in it. Shown as if it were, a fresh meal could be
 * changed and saved over the one already planned.
 */
const isWithoutPlan = (state: Loaded<Opened>): boolean =>
  state.kind === 'ready' && state.value.saved === undefined;

/** The menu, and what this household has saved if the device may see it. */
function useOpened(menuId: string, planId: string | undefined, signedIn: boolean): Loading<Opened> {
  const { api, loadCatalogue } = useServices();
  const load = useCallback(async (): Promise<Opened> => {
    const [catalogue, household, saved] = await Promise.all([
      loadCatalogue(),
      signedIn ? peopleList.read(api) : null,
      signedIn && planId !== undefined ? getPlan(api, planId) : undefined,
    ]);
    const menu = catalogue.menus[menuId];
    if (!menu) throw new ApiFailure('not-found', `There is no menu "${menuId}"`);
    return { menu, catalogue, household: household?.value ?? null, saved };
  }, [api, loadCatalogue, signedIn, menuId, planId]);
  const loading = useLoaded(load);
  return isWithoutPlan(loading.state) && signedIn && planId !== undefined
    ? { ...loading, state: { kind: 'loading' } }
    : loading;
}

/** The meal as it stands: what has been changed here, or what was saved, or a fresh one. */
function openMenu({ saved, ...data }: Opened, edited: MealDraft | null): OpenMenu {
  const { menu, catalogue, household } = data;
  const now = Date.now();
  const made = edited ?? (saved ? draftOf(saved, menu, now) : newDraft(menu, now));
  const draft = household ? onlyListed(made, household) : made;
  const counted = household && countNamed({ menu, draft, recipes: catalogue.recipes, household });
  return { ...data, draft, counted, missing: missingFrom(menu, draft) };
}

const AFTER = {
  adjust: (plan: string) => withQuery(ROUTES.adjust, { plan }),
  plan: (id: string) => withQuery(ROUTES.plan, { id }),
};

export function useMenuPage(menuId: string, planId: string | undefined): MenuPage {
  const { address, api, session } = useServices();
  const signedIn = useStore(session.token) !== null;
  const { state, reload } = useOpened(menuId, planId, signedIn);
  const [edited, setEdited] = useState<MealDraft | null>(null);
  const [latest, setLatest] = useState<SavedPlan | undefined>();
  const [wanted, setWanted] = useState(false);

  // Someone else's change is shown in place of this one, as the message says.
  const startAgain = useCallback(() => {
    setEdited(null);
    setLatest(undefined);
    reload();
  }, [reload]);
  const { saving, problem, run } = useSaving(startAgain);

  const open = useMemo(
    (): Loaded<OpenMenu> =>
      state.kind === 'ready' ? { kind: 'ready', value: openMenu(state.value, edited) } : state,
    [state, edited],
  );
  const saved = latest ?? (state.kind === 'ready' ? state.value.saved : undefined);

  const next = (to: keyof typeof AFTER): void => {
    setWanted(true);
    if (!signedIn || open.kind !== 'ready') return;
    const { menu, catalogue, draft } = open.value;
    void run(async () => {
      const meal = { menu, draft, recipes: catalogue.recipes, saved };
      const { plan } = await saveMeal(api, meal, setLatest);
      address.go(AFTER[to](plan.id));
    });
  };

  return {
    state: open,
    signedIn,
    change: setEdited,
    plan: saved?.plan.id,
    saving,
    problem,
    next,
    needsSignIn: !signedIn && (wanted || planId !== undefined),
  };
}
