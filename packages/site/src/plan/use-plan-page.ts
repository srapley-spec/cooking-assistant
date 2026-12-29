import type { Household, Mark, PlanTimeline, SavedPlan } from '@cooking-assistant/core';
import { useCallback, useMemo, useState } from 'preact/hooks';
import { peopleList } from '../api/private-lists.ts';
import { getPlan, getTimeline, markEarlyStep, savePlan } from '../api/plans.ts';
import { useStartCook, useStartPrep } from '../cook/use-start-cook.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { nameOf } from '../meal/name-of.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { mealSteps } from '../meal/meal-steps.ts';
import { movePlan } from '../meal/move-plan.ts';
import { needsInWords } from '../meal/needs-in-words.ts';
import { stepNeeds } from '../meal/step-needs.ts';
import type { MealStep } from '../components/meal-steps.tsx';
import { useServices } from '../services.ts';
import { toPlanView, type PlanView } from './plan-view.ts';

interface Fetched {
  saved: SavedPlan;
  timeline: PlanTimeline;
  catalogue: Catalogue;
  household: Household;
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
  /** Starts the timers of one block of what is done beforehand. */
  startPrep: (block: string) => void;
  /** Says an early step is done or skipped, or takes that back. */
  mark: (step: string, mark: Mark | 'undo') => void;
}

function toReady({ saved, timeline, catalogue, household }: Fetched): ReadyPlan {
  const { plan } = saved;
  return {
    id: plan.id,
    steps: mealSteps({ current: 'plan', menu: plan.menu, plan: plan.id }),
    view: toPlanView({
      plan,
      name: nameOf(plan, catalogue),
      ...timeline,
      needLines: needsInWords(timeline.needs, household, catalogue.recipes),
      recipes: catalogue.recipes,
      neededFor: stepNeeds(plan, catalogue.recipes),
    }),
  };
}

export function usePlanPage(id: string): PlanPage {
  const { api, loadCatalogue } = useServices();
  const load = useCallback(async (): Promise<Fetched> => {
    const [saved, timeline, catalogue, people] = await Promise.all([
      getPlan(api, id),
      getTimeline(api, id),
      loadCatalogue(),
      peopleList.read(api),
    ]);
    return { saved, timeline, catalogue, household: people.value };
  }, [api, loadCatalogue, id]);
  const { state, set, change, reload } = useLoaded(load);
  const { saving, problem, run } = useSaving(reload);
  const [moved, setMoved] = useState(0);

  const move = (minutes: number): void => {
    if (state.kind !== 'ready') return;
    const { saved } = state.value;
    void run(async () => {
      await savePlan(api, { revision: saved.revision, plan: movePlan(saved.plan, minutes) });
      setMoved((before) => before + minutes);
      // The meal has moved. If only its new times cannot be fetched, that is what to try again.
      await load().then(set, reload);
    });
  };

  const mark: PlanPage['mark'] = (step, as) =>
    void run(async () => {
      const { marks } = await markEarlyStep(api, id, step, as);
      change((was) => ({ ...was, timeline: { ...was.timeline, marks } }));
    });

  const startCook = useStartCook(run);
  const start = (): void => {
    if (state.kind === 'ready') startCook(state.value.saved.plan);
  };

  const beginPrep = useStartPrep(run);
  const startPrep = (block: string): void => {
    if (state.kind === 'ready') beginPrep(state.value.saved.plan, block);
  };

  const ready = useMemo(
    (): Loaded<ReadyPlan> =>
      state.kind === 'ready' ? { kind: 'ready', value: toReady(state.value) } : state,
    [state],
  );
  return { state: ready, saving, problem, moved, move, start, startPrep, mark };
}
