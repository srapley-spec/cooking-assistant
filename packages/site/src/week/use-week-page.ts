import type { HeartList, ListedPlan, SavedPlan } from '@cooking-assistant/core';
import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { getHeartList } from '../api/assistant.ts';
import { getPlans } from '../api/plans.ts';
import { getShoppingFor } from '../api/shopping.ts';
import settings from '../config/week.json';
import { formatDay } from '../format/time.ts';
import { NO_HEARTS } from '../household/heart-views.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useServices } from '../services.ts';
import { shoppingLeft } from '../shop/shop-view.ts';
import type { MealIdea } from './meal-ideas.ts';
import { useMealChanges, type MealChanges } from './use-meal-changes.ts';
import { useToday } from './use-today.ts';
import { toWeekView, type WeekData, type WeekView } from './week-view.ts';

export interface OpenWeek extends WeekData {
  hearts: HeartList;
  view: WeekView;
}

/** The one thing opened on the screen: adding to a day, or moving or removing a meal. */
export interface Opened {
  what: 'add' | 'move' | 'remove';
  /** The day, or the meal's id. */
  of: string;
}

export interface WeekPage {
  /** The calendar day it is. */
  today: string;
  label: string;
  state: Loaded<OpenWeek>;
  problem: string | null;
  opened: Opened | null;
  toggle: (opened: Opened) => void;
  showMore: () => void;
  changes: Pick<MealChanges, 'saving' | 'done' | 'undo'>;
  add: (idea: MealIdea, date: string) => void;
  move: (id: string, date: string) => void;
  remove: (id: string) => void;
  /** Whether choices made for a meal here are not saved to it yet. */
  hasUnsaved: (id: string) => boolean;
  reload: () => void;
  /** How often a meal here was added, moved or taken off, so that the list can follow. */
  mealChanges: number;
}

const isSame = (a: Opened | null, b: Opened): boolean => a?.what === b.what && a.of === b.of;

export function useWeekPage(): WeekPage {
  const { api, drafts, loadCatalogue, platform } = useServices();
  const today = useToday();
  const [daysShown, setDaysShown] = useState(settings.daysShown);
  const [opened, setOpened] = useState<Opened | null>(null);

  const load = useCallback(async () => {
    const [plans, list, catalogue, hearts] = await Promise.all([
      getPlans(api),
      getShoppingFor(api, { from: today }),
      loadCatalogue(),
      // Favourites only order and mark what is suggested, so the week does not wait on them.
      getHeartList(api).catch(() => NO_HEARTS),
    ]);
    return { plans, shopped: list.meals, left: shoppingLeft(list), catalogue, hearts };
  }, [api, loadCatalogue, today]);
  const { state, reload, problem } = useLoaded(load, { keep: true });
  useEffect(() => platform.on('app.foreground', reload), [platform, reload]);

  const open = useMemo((): Loaded<OpenWeek> => {
    if (state.kind !== 'ready') return state;
    const view = toWeekView(state.value, { today, daysShown });
    return { kind: 'ready', value: { ...state.value, view } };
  }, [state, today, daysShown]);

  const [mealChanges, setMealChanges] = useState(0);
  const followChange = useCallback(() => {
    setMealChanges((before) => before + 1);
    reload();
  }, [reload]);
  const changes = useMealChanges(today, followChange);
  const data = open.kind === 'ready' ? open.value : null;
  // Its food is on a list by now, which taking the meal off again would leave there unsaid.
  const canUndo = !data?.shopped.some(({ plan, sent }) => plan === changes.added && sent > 0);
  /** Finds the plan as it was last read, and closes what was open once it is changed. */
  const change = (id: string, to: (saved: ListedPlan, week: WeekData) => Promise<boolean>) => {
    const saved = data?.plans.find(({ plan }) => plan.id === id);
    if (saved && data) void to(saved, data).then((isDone) => isDone && setOpened(null));
  };

  return {
    today,
    label: formatDay(`${today}T12:00`),
    state: open,
    problem: changes.problem ?? problem,
    opened,
    toggle: (wanted) => setOpened((before) => (isSame(before, wanted) ? null : wanted)),
    showMore: () => setDaysShown((before) => before + settings.daysShown),
    changes: { ...changes, undo: canUndo ? changes.undo : null },
    add: ({ source }, date) => {
      if (!data) return;
      void changes.add(source, date, data.catalogue).then((isDone) => isDone && setOpened(null));
    },
    move: (id, date) =>
      change(id, (saved: SavedPlan, { catalogue }) => changes.move(saved, date, catalogue)),
    remove: (id) => change(id, ({ plan }, { catalogue }) => changes.remove(plan, catalogue)),
    hasUnsaved: (id) => drafts.has(id),
    reload,
    mealChanges,
  };
}
