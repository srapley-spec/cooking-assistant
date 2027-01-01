import type { CookMode, Mark, OvenRequest, ProbePut } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import cookConfig from '../config/cook.json';
import { useKept } from '../live/use-kept.ts';
import { useServices } from '../services.ts';
import { FINISHED, insteadOfSteps } from './cook-notice.ts';
import { toCookView, type CookView } from './cook-view.ts';
import type { StepChoices } from './timer-view.ts';
import { useAloud, type Aloud } from './use-aloud.ts';
import { useCookMeal, type CookMeal } from './use-cook-meal.ts';
import { useCurves } from './use-curves.ts';
import { useEnding, type Ending } from './use-ending.ts';
import { useLiveCook, type LiveCookControl } from './use-live-cook.ts';
import { useNotifications, type Notifications } from './use-notifications.ts';

/** Steps stay in sight once finished, unless this device was told otherwise. */
const keepsFinished = (kept: unknown): boolean => kept !== false;

type Step = Pick<StepChoices, 'id' | 'text'>;

export interface CookPage extends CookMeal, Ending {
  /** Null when there is no cook to show; `message` then says why. */
  view: CookView | null;
  message: string;
  /** True when a cook could be started. */
  idle: boolean;
  problem: string | null;
  saving: boolean;
  notifications: Notifications;
  aloud: Aloud;
  openTimer: string | null;
  toggleTimer: (id: string) => void;
  select: (id: string | null) => void;
  toggleEarlier: () => void;
  showEarlier: boolean;
  /** Whether finished steps stay in the list. This device remembers it. */
  finishedInPlace: boolean;
  keepFinishedInPlace: (keep: boolean) => void;
  lastDone: Step | null;
  mark: (step: Step, as: Mark | 'undo') => void;
  giveTime: (step: string, minutes: number) => void;
  /** In a cook at its own pace: sets a timer going now, or with false takes that back. */
  start: (step: string, begin: boolean) => void;
  /** What you need, on the own-pace screen: null until somebody chooses, and then as chosen. */
  showNeeds: boolean | null;
  toggleNeeds: (shown: boolean) => void;
  /** These answer whether it was saved, so that a form can keep what was typed. */
  addTimer: (text: string, minutes: number) => Promise<boolean>;
  read: (probe: number, value: number) => Promise<boolean>;
  putProbe: (probe: number, place: ProbePut | null) => Promise<boolean>;
  orderOven: (oven: string, request: OvenRequest) => Promise<boolean>;
  shift: (minutes: number) => void;
  setSpeaker: (on: boolean) => void;
  settle: (change: string, as: 'confirm' | 'undo') => void;
  sayNext: () => void;
  startExample: (mode: CookMode) => void;
}

/** Every change goes to the Worker, which answers with the whole cook. */
function useChanges({ change }: LiveCookControl) {
  const { api } = useServices();
  return {
    giveTime: (step: string, minutes: number) =>
      change((cook) => api.changeTimer(cook, step, minutes)),
    start: (step: string, begin: boolean) => change((cook) => api.startStep(cook, step, begin)),
    addTimer: (text: string, minutes: number) =>
      change((cook) => api.addTimer(cook, text, minutes)),
    shift: (minutes: number) => change((cook) => api.shift(cook, minutes)),
    read: (probe: number, value: number) => change((cook) => api.addReading(cook, probe, value)),
    putProbe: (probe: number, place: ProbePut | null) =>
      change((cook) => api.putProbe(cook, probe, place)),
    orderOven: (oven: string, request: OvenRequest) =>
      change((cook) => api.orderOven(cook, oven, request)),
    setSpeaker: (on: boolean) => change((cook) => api.setSpeaker(cook, on)),
    settle: (id: string, as: 'confirm' | 'undo') =>
      change((cook) => api.settleChange(cook, id, as)),
  };
}

/** `asked` is the plan the person came from, if they came from one. */
export function useCookPage(asked?: string): CookPage {
  const { platform } = useServices();
  const control = useLiveCook();
  const { live, waiting, saving, problem, mark, lastDone } = control;
  const curves = useCurves(live);
  const [openTimer, setOpenTimer] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [showEarlier, setShowEarlier] = useState(false);
  const [showNeeds, setShowNeeds] = useState<boolean | null>(null);
  const [finishedInPlace, keepFinishedInPlace] = useKept(
    cookConfig.finishedInPlaceKey,
    keepsFinished,
  );
  const message = insteadOfSteps(live);
  const wishes = { selected, showEarlier, finishedInPlace };
  const view =
    live.cook && message === null
      ? toCookView(live, { cook: live.cook, waiting, curves, wishes })
      : null;

  const cookMeal = useCookMeal(live, asked);

  return {
    ...cookMeal,
    view,
    message: cookMeal.finished === null ? (message ?? '') : FINISHED,
    idle: live.link === 'idle' || live.cook?.finished === true,
    problem,
    saving,
    notifications: useNotifications(),
    aloud: useAloud(),
    openTimer,
    toggleTimer: (id) => setOpenTimer((open) => (open === id ? null : id)),
    select: setSelected,
    showNeeds,
    toggleNeeds: setShowNeeds,
    showEarlier,
    toggleEarlier: () => setShowEarlier((shown) => !shown),
    finishedInPlace,
    keepFinishedInPlace,
    lastDone,
    mark: (step, as) => {
      mark(step, as);
      // Move on to whatever is next, unless the person is putting something right.
      if (as === 'undo') return;
      setSelected(null);
      // Small once finished, so that the list moves on too.
      if (finishedInPlace) setOpenTimer(null);
    },
    ...useChanges(control),
    ...useEnding(control),
    sayNext: () => {
      if (view?.nextAloud) void platform.speak('next', view.nextAloud);
    },
    startExample: (mode) => control.start(cookConfig.exampleCook, mode),
  };
}
