/** Everything the cook screen says, worked out from the live state. */
import type { CookState, OvenState, PendingChange, ProbeCurve } from '@cooking-assistant/core';
import type { OvenLineView } from '../components/oven-line.tsx';
import type { ProbeTileProps } from '../components/probe-tile.tsx';
import { formatClock } from '../format/time.ts';
import type { LiveCook } from '../live/cook-connection.ts';
import { toPlotView, type PlotView } from '../plot/plot-view.ts';
import { readByHand } from './by-hand.ts';
import { isMeal, noticeFor, servingText } from './cook-notice.ts';
import { toMealView, type MealView, type MealWishes } from './meal-view.ts';
import { toOvenControls, type OvenControlView } from './oven-control.ts';
import { toOvenLine } from './oven-view.ts';
import { toPaceView, type PaceView } from './pace-view.ts';
import { toProbePlaces, type ProbePlacesView } from './probe-places.ts';
import { toProbeTile } from './probe-view.ts';
import {
  toFinishedViews,
  toTimerViews,
  withFinishedInPlace,
  type FinishedInPlace,
  type TimerView,
} from './timer-view.ts';
import { toWarnings, type WarningsView } from './warnings-view.ts';

export interface CookView {
  serving: string;
  /** False for prep alone, which is saved only as ticks on the plan. */
  isMeal: boolean;
  clock: string;
  notice: string | null;
  warnings: WarningsView;
  /** Set for a cook at its own pace, which is drawn from this and not from the timers. */
  own: PaceView | null;
  /** What is still to be done. */
  timers: TimerView[];
  /** The list to show: the timers, and with them what is finished if it is kept in place. */
  listed: (TimerView | FinishedInPlace)[];
  /** Steps already dealt with, when they are folded away and asked for. */
  finished: TimerView[];
  /** The next instruction as a sentence to say aloud. */
  nextAloud: string | null;
  meal: MealView;
  /** Whether anything at all is being measured. */
  measured: boolean;
  probes: ProbeTileProps[];
  /** What each probe is in, and what it could be in. Null when the Worker cannot be told. */
  probePlaces: ProbePlacesView | null;
  plot: PlotView | null;
  ovens: OvenLineView[];
  /** By oven: how it can be set from here. Empty when the house cannot be told. */
  ovenControls: Readonly<Record<string, OvenControlView>>;
  /** Probes whose temperature a person has to type in, because nothing reports it. */
  byHand: { number: number; label: string }[];
  /** Null where there is no kitchen speaker to switch. */
  speakerOn: boolean | null;
  shifted: number;
  changes: PendingChange[];
}

interface CookParts {
  cook: CookState;
  waiting: number;
  curves: ProbeCurve[];
  wishes: MealWishes;
}

/** Without those of a probe that turned out to be in nothing. */
const curvesInUse = (curves: ProbeCurve[], { spareProbes = [] }: CookState): ProbeCurve[] =>
  curves.filter((curve) => !spareProbes.some(({ number }) => number === curve.number));

/** One the house says nothing of is still shown if it can be set. */
function ovensToShow({ mode, degraded, ovens }: CookState): OvenState[] {
  if (mode === 'away') return [];
  return degraded ? ovens.filter(({ control }) => control) : ovens;
}

function toNextAloud(timers: TimerView[]): string | null {
  const [first] = timers;
  return first ? `${first.row.away}: ${first.row.text}.` : null;
}

export function toCookView(live: LiveCook, { cook, waiting, curves, wishes }: CookParts): CookView {
  const timers = toTimerViews(cook);
  return {
    serving: servingText(cook),
    isMeal: isMeal(cook),
    clock: formatClock(cook.now),
    notice: noticeFor(live, cook, waiting),
    warnings: toWarnings(cook),
    own: toPaceView(cook),
    timers,
    listed: wishes.finishedInPlace ? withFinishedInPlace(timers, cook) : timers,
    finished: wishes.showEarlier && !wishes.finishedInPlace ? toFinishedViews(cook) : [],
    nextAloud: toNextAloud(timers),
    meal: toMealView(cook, wishes),
    measured: cook.probes.length + (cook.spareProbes?.length ?? 0) + cook.ovens.length > 0,
    probes: cook.probes.map((probe) => toProbeTile(probe, { steps: cook.steps, curves })),
    probePlaces: toProbePlaces(cook),
    plot: toPlotView({
      curves: curvesInUse(curves, cook),
      probes: cook.probes,
      now: Date.parse(cook.now),
    }),
    ovens: ovensToShow(cook).map(toOvenLine),
    ovenControls: toOvenControls(ovensToShow(cook)),
    byHand: readByHand(cook).map(({ number, label }) => ({ number, label })),
    speakerOn: cook.mode === 'home' ? cook.speaker.on : null,
    shifted: cook.shiftMinutes,
    changes: cook.changes,
  };
}
