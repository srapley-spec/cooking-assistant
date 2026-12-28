import type { PlanTimeline, SavedPlan } from '@cooking-assistant/core';
import { useCallback, useMemo, useState } from 'preact/hooks';
import { getPlan, getTimeline, savePlan } from '../api/plans.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { fetchCatalogue } from '../catalogue/fetch-catalogue.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { mealSteps } from '../meal/meal-steps.ts';
import { movePlan } from '../meal/move-plan.ts';
import { stepNeeds } from '../meal/step-needs.ts';
import type { MealStep } from '../components/meal-steps.tsx';
import { ROUTES } from '../routes.ts';
import { useServices } from '../services.ts';
import { toPlanView, type PlanView } from './plan-view.ts';

interface Fetched {
  saved: SavedPlan;
  timeline: PlanTimeline;
  catalogue: Catalogue;
}

export interface ReadyPlan {
  id: string;
  view: PlanView;
  steps: MealStep[];
}

export interface PlanPage {
  state: Loaded<ReadyPlan>;
  saving: boolean;
  problem: string | null;
  /** How far this visit has moved the meal, in minutes. */
  moved: number;
  move: (minutes: number) => void;
  start: () => void;
}

const ALREADY_COOKING = { conflict: 'Something is already being cooked. Open Cook to see it.' };

function toReady({ saved, timeline, catalogue }: Fetched): ReadyPlan {
  const { plan } = saved;
  const menu = catalogue.menus.find(({ id }) => id === plan.menu);
  return {
    id: plan.id,
    steps: mealSteps({ current: 'plan', menu: plan.menu, plan: plan.id }),
    view: toPlanView({
      plan,
      name: plan.name ?? menu?.name ?? 'This meal',
      ...timeline,
      recipes: catalogue.recipes,
      neededFor: stepNeeds(plan, catalogue.recipes),
    }),
  };
}

export function usePlanPage(id: string): PlanPage {
  const { api } = useServices();
  const load = useCallback(async (): Promise<Fetched> => {
    const [saved, timeline, catalogue] = await Promise.all([
      getPlan(api, id),
      getTimeline(api, id),
      fetchCatalogue(),
    ]);
    return { saved, timeline, catalogue };
  }, [api, id]);
  const { state, set, reload } = useLoaded(load);
  const { saving, problem, run } = useSaving(reload);
  const [moved, setMoved] = useState(0);

  const move = (minutes: number): void => {
    if (state.kind !== 'ready') return;
    const { saved } = state.value;
    void run(async () => {
      await savePlan(api, { revision: saved.revision, plan: movePlan(saved.plan, minutes) });
      setMoved((before) => before + minutes);
      set(await load());
    });
  };

  const start = (): void => {
    if (state.kind !== 'ready') return;
    const { plan } = state.value.saved;
    void run(async () => {
      await api.startCook(plan.id, plan.kitchen);
      location.assign(ROUTES.cook);
    }, ALREADY_COOKING);
  };

  const ready = useMemo(
    (): Loaded<ReadyPlan> =>
      state.kind === 'ready' ? { kind: 'ready', value: toReady(state.value) } : state,
    [state],
  );
  return { state: ready, saving, problem, moved, move, start };
}
