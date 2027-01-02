import {
  howMuchToAsk,
  type Household,
  type Mark,
  type Plan,
  type PlanTimeline,
  type SavedPlan,
} from '@cooking-assistant/core';
import { useCallback, useMemo, useState } from 'preact/hooks';
import { peopleList } from '../api/private-lists.ts';
import { getPlan, getTimeline, markEarlyStep, savePlan } from '../api/plans.ts';
import { useHowMuch, type HowMuchPage } from '../amounts/use-how-much.ts';
import { useStartCook, useStartPrep } from '../cook/use-start-cook.ts';
import { useStepStatuses, type StepStatuses } from '../cook/use-step-statuses.ts';
import { leftOutText } from '../household/who-counts.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { nameOf } from '../meal/name-of.ts';
import { useLoaded, whenReady, type Loaded } from '../loading/use-loaded.ts';
import { useSaving, type Saving } from '../loading/use-saving.ts';
import type { MealStage } from '../meal/meal-steps.ts';
import { useMeal, type Meal } from '../meal/use-meal.ts';
import { movePlan } from '../meal/move-plan.ts';
import { needsInWords } from '../meal/needs-in-words.ts';
import { useServices } from '../services.ts';
import { dateOf } from '../format/time.ts';
import { planAhead, type WhenToPrep } from './ahead-choice.ts';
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
}

export interface PlanPage {
  meal: Meal;
  state: Loaded<ReadyPlan>;
  saving: boolean;
  problem: string | null;
  /** How far this visit has moved the meal, in minutes. */
  moved: number;
  move: (minutes: number) => void;
  /** Says when to do what can be done ahead. */
  getAhead: (when: WhenToPrep) => void;
  /** How much to make. Null when there is nothing to ask. */
  howMuch: HowMuchPage | null;
  start: () => void;
  /** Starts the timers of one block of what is done beforehand. */
  startPrep: (block: string) => void;
  /** Says an early step is done or skipped, or takes that back. */
  mark: (step: string, mark: Mark | 'undo') => void;
}

function toReady(
  { saved, timeline, catalogue, household }: Fetched,
  statuses: StepStatuses,
): ReadyPlan {
  const { plan } = saved;
  return {
    id: plan.id,
    view: toPlanView({
      plan,
      name: nameOf(plan, catalogue),
      ...timeline,
      leftOut: leftOutText(household, saved.coming),
      needLines: needsInWords(timeline.needs, household, catalogue.recipes),
      recipes: catalogue.recipes,
      asksHowMuch: howMuchToAsk(plan, catalogue.recipes).length > 0,
      statuses,
      today: dateOf(Date.now()),
    }),
  };
}

/** Starting the cook, or the timers of one block of what is done beforehand. */
function useStarting(fetched: Fetched | null, run: Saving['run']) {
  const startCook = useStartCook(run);
  const startPrep = useStartPrep(run);
  return {
    start: () => {
      if (fetched) startCook(fetched.saved.plan);
    },
    startPrep: (block: string) => {
      if (fetched) startPrep(fetched.saved.plan, block);
    },
  };
}

/** `stage` is `cook` where the plan stands in for a cook that has not been started. */
export function usePlanPage(id: string, stage: MealStage = 'plan'): PlanPage {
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

  const save = (change: (plan: Plan) => Plan, onSaved?: () => void): void => {
    if (state.kind !== 'ready') return;
    const { saved } = state.value;
    void run(async () => {
      await savePlan(api, { revision: saved.revision, plan: change(saved.plan) });
      onSaved?.();
      // It is saved. If only its new times cannot be fetched, that is what to try again.
      await load().then(set, reload);
    });
  };
  const move = (minutes: number): void =>
    save(
      (plan) => movePlan(plan, minutes),
      () => setMoved((before) => before + minutes),
    );
  const getAhead = (when: WhenToPrep): void => save((plan) => planAhead(plan, when));

  const howMuch = useHowMuch(whenReady(state), (plan) => save(() => plan));

  const mark: PlanPage['mark'] = (step, as) =>
    void run(async () => {
      const { marks } = await markEarlyStep(api, id, step, as);
      change((was) => ({ ...was, timeline: { ...was.timeline, marks } }));
    });

  const starting = useStarting(whenReady(state), run);
  const menu = state.kind === 'ready' ? state.value.saved.plan.menu : undefined;
  const meal = useMeal(stage, { plan: id, menu });
  const statuses = useStepStatuses(meal.cook);
  const ready = useMemo(
    (): Loaded<ReadyPlan> =>
      state.kind === 'ready' ? { kind: 'ready', value: toReady(state.value, statuses) } : state,
    [state, statuses],
  );
  return {
    meal,
    state: ready,
    saving,
    problem,
    moved,
    move,
    getAhead,
    howMuch,
    ...starting,
    mark,
  };
}
