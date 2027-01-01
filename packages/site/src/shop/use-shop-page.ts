import type { SavedPlan } from '@cooking-assistant/core';
import { useCallback, useMemo, useState } from 'preact/hooks';
import { useHowMuch, type HowMuchPage } from '../amounts/use-how-much.ts';
import { getPlan, savePlan } from '../api/plans.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { useStartCook } from '../cook/use-start-cook.ts';
import { count } from '../format/words.ts';
import { both, useLoaded, whenReady, type Loaded } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { nameOf } from '../meal/name-of.ts';
import { useMeal, type Meal } from '../meal/use-meal.ts';
import { useServices } from '../services.ts';
import { forDishes, toShoppingView, type ShoppingView } from './shop-view.ts';
import { useBuying, type Buying } from './use-buying.ts';

export interface ReadyShop {
  id: string;
  title: string;
  /** Who it is for, and whether the meal was adjusted. */
  summary: string;
  view: ShoppingView;
  /** Why there is no list, when the meal no longer works with its recipes. */
  problems: string[];
}

export interface ShopPage {
  meal: Meal;
  state: Loaded<ReadyShop>;
  buying: Buying;
  problem: string | null;
  /** How much to make. Null when there is nothing to ask. */
  howMuch: HowMuchPage | null;
  starting: boolean;
  start: () => void;
}

interface Fetched {
  saved: SavedPlan;
  catalogue: Catalogue;
}

function summaryOf({ plan }: SavedPlan): string {
  const people = `For ${count(plan.headCount, 'person', 'people')}`;
  const changes = plan.adaptations?.length ?? 0;
  return changes === 0 ? `${people}.` : `${people}, with ${count(changes, 'change')} made.`;
}

/** One meal's own part of the shopping, with the same ticks as the list for the week. */
export function useShopPage(id: string): ShopPage {
  const { api, loadCatalogue } = useServices();
  const load = useCallback(async (): Promise<Fetched> => {
    const [saved, catalogue] = await Promise.all([getPlan(api, id), loadCatalogue()]);
    return { saved, catalogue };
  }, [api, loadCatalogue, id]);
  const { state, change, reload } = useLoaded(load);
  const [changes, setChanges] = useState(0);
  const buying = useBuying({ plan: id }, { changes });

  const ready = useMemo((): Loaded<ReadyShop> => {
    const all = both(state, buying.state);
    if (all.kind !== 'ready') return all;
    const [{ saved, catalogue }, list] = all.value;
    const dish = (one: string) => catalogue.recipes[one]?.name ?? one;
    const value = {
      id,
      title: nameOf(saved.plan, catalogue),
      summary: summaryOf(saved),
      view: toShoppingView(list, forDishes(dish)),
      problems: list.meals.flatMap(({ problems }) => problems.map(({ message }) => message)),
    };
    return { kind: 'ready', value };
  }, [state, buying.state, id]);

  const cook = useSaving(reload);
  const startCook = useStartCook(cook.run);
  const start = (): void => {
    if (state.kind === 'ready') startCook(state.value.saved.plan);
  };
  const howMuch = useHowMuch(
    whenReady(state),
    (plan) =>
      void cook.run(async () => {
        if (state.kind !== 'ready') return;
        const { revision } = state.value.saved;
        const saved = await savePlan(api, { revision, plan });
        change((was) => ({ ...was, saved }));
        setChanges((before) => before + 1);
      }),
  );
  const menu = state.kind === 'ready' ? state.value.saved.plan.menu : undefined;
  const shopping = buying.state.kind === 'ready' ? buying.state.value.meals[0] : undefined;
  return {
    meal: useMeal('shop', { plan: id, menu, shopping }),
    state: ready,
    buying,
    problem: cook.problem,
    howMuch,
    starting: cook.saving,
    start,
  };
}
