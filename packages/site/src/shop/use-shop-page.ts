import type { PlannedShoppingLine, SavedPlan } from '@cooking-assistant/core';
import { useCallback, useMemo, useRef, useState } from 'preact/hooks';
import { getPlan, getShopping, saveHave } from '../api/plans.ts';
import { useStartCook } from '../cook/use-start-cook.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { problemText } from '../loading/problem-text.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { mealSteps } from '../meal/meal-steps.ts';
import type { MealStep } from '../components/meal-steps.tsx';
import { useServices } from '../services.ts';
import { toShopView, type ShopView } from './shop-view.ts';

interface Fetched {
  saved: SavedPlan;
  lines: PlannedShoppingLine[];
  catalogue: Catalogue;
}

export interface ReadyShop {
  id: string;
  title: string;
  view: ShopView;
  steps: MealStep[];
}

export interface ShopPage {
  state: Loaded<ReadyShop>;
  problem: string | null;
  setToBuy: (line: string, toBuy: boolean) => void;
  starting: boolean;
  start: () => void;
}

const withHave = (line: string, have: boolean) => (fetched: Fetched) => ({
  ...fetched,
  lines: fetched.lines.map((one) => (one.id === line ? { ...one, have } : one)),
});

function toReady({ saved: { plan }, lines, catalogue }: Fetched): ReadyShop {
  const menu = catalogue.menus[plan.menu ?? ''];
  return {
    id: plan.id,
    title: plan.name ?? menu?.name ?? 'This meal',
    view: toShopView(lines, plan, catalogue.recipes),
    steps: mealSteps({ current: 'shop', menu: plan.menu, plan: plan.id }),
  };
}

export function useShopPage(id: string): ShopPage {
  const { api, loadCatalogue } = useServices();
  const load = useCallback(async (): Promise<Fetched> => {
    const [saved, { lines }, catalogue] = await Promise.all([
      getPlan(api, id),
      getShopping(api, id),
      loadCatalogue(),
    ]);
    return { saved, lines, catalogue };
  }, [api, loadCatalogue, id]);
  const { state, change } = useLoaded(load);
  const [problem, setProblem] = useState<string | null>(null);

  // Ticks go one after another, so that ticking and unticking a line ends as it was left.
  const queue = useRef(Promise.resolve());
  const setToBuy = (line: string, toBuy: boolean): void => {
    setProblem(null);
    change(withHave(line, !toBuy));
    queue.current = queue.current.then(async () => {
      try {
        await saveHave(api, id, line, !toBuy);
      } catch (error) {
        change(withHave(line, toBuy));
        setProblem(problemText(error));
      }
    });
  };

  const ready = useMemo(
    (): Loaded<ReadyShop> =>
      state.kind === 'ready' ? { kind: 'ready', value: toReady(state.value) } : state,
    [state],
  );
  const cook = useSaving();
  const startCook = useStartCook(cook.run);
  const start = (): void => {
    if (state.kind === 'ready') startCook(state.value.saved.plan);
  };
  return {
    state: ready,
    problem: problem ?? cook.problem,
    setToBuy,
    starting: cook.saving,
    start,
  };
}
