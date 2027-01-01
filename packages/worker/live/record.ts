import type {
  CookMode,
  CookPace,
  CookState,
  FoodKind,
  HoldRule,
  Kitchen,
  LiveStep,
  MarkRecord,
  Marks,
  PendingChange,
  PlannedTimes,
  ProbeCurve,
} from '@cooking-assistant/core';
import type { LoggedAnnouncement } from './alert-log.ts';
import type { OvenLink, OvenOrder } from './oven-orders.ts';
import type { RunningCook } from './running.ts';

/** A change the assistant made, with what is needed to put it back. */
export interface Change extends PendingChange {
  before: Before;
}

/** How far one step moved. A hold under way moves only its end. */
export interface StepMove {
  start: number;
  end: number;
  dueBy: number;
}

/** By step id. */
export type StepMoves = Record<string, StepMove>;

/** How far things moved, in milliseconds. Kept as distances, so undoing leaves later moves alone. */
export interface Moved {
  steps: StepMoves;
  /** By the step of each change then waiting: how far things would have moved without it. */
  beneath: Record<string, StepMoves>;
  /** By place in the list of courses. */
  courses: number[];
  /** What it added to the total said to be running late. */
  minutes: number;
}

/** What undoing puts back. Anything left out was not touched. */
export interface Before {
  /** The step as it would be without the change, or null if the change created it. */
  step?: LiveStep | null;
  /** The step's mark as it was, or null if it had none. */
  mark?: MarkRecord | null;
  /** How far other steps would have moved, had the change not been made. */
  others?: StepMoves;
  /** What a move of the schedule did. */
  moved?: Moved;
}

/** A step for the day before or that morning, and what had been said about it when the cook began. */
export interface PrepRow extends Pick<LiveStep, 'id' | 'recipeId' | 'text'> {
  marked?: MarkRecord;
}

/** What a cook starts from: a plan's timeline, or an invented example. */
export interface CookSeed {
  id: string;
  /** The plan it was started from. Null for an invented example. */
  plan: string | null;
  /** By recipe id: the commit of the recipe as it was cooked. */
  pins: Record<string, string>;
  mode: CookMode;
  /** Who sets the pace. Left out, as in every cook stored before there was a choice: the clock. */
  pace?: CookPace;
  /** At its own pace: the steps in the order to list them, which is how their recipe is written. */
  listed?: string[];
  /** It holds only what is done beforehand, and ends by itself when that is done. */
  prepOnly: boolean;
  /** Has no times, so nothing announces it. Kept for the record of the cook. */
  prep: PrepRow[];
  courses: CookState['courses'];
  steps: LiveStep[];
  /** What it is cooked in, so that re-timing knows what is busy. Private: never sent out. */
  kitchen: Kitchen;
  /** The lowest temperature for food kept hot. Null when nobody has set one. */
  hotHolding: HoldRule | null;
  /** What a probe can be said to be in. Kept with the cook, so that it needs nothing fetched. */
  foodKinds?: FoodKind[];
}

/** Everything stored about a running cook, except its readings and its alert log. */
export interface LiveRecord extends CookSeed {
  startedAt: string;
  finishedAt: string | null;
  /** When the house was last heard from. */
  heardAt: string;
  shiftMinutes: number;
  speakerOn: boolean;
  marks: Marks;
  /** When each step was first meant to happen, kept for the record of the cook. */
  planned: PlannedTimes;
  changes: Change[];
  /** When the house last asked for orders, and by oven, what stops it from being set. */
  ovenLink?: OvenLink;
  /** The last order for each oven. */
  ovenOrders?: Record<string, OvenOrder>;
}

export function newRecord(seed: CookSeed, now: string): LiveRecord {
  return {
    ...seed,
    startedAt: now,
    finishedAt: null,
    heardAt: now,
    shiftMinutes: 0,
    speakerOn: true,
    marks: {},
    planned: Object.fromEntries(seed.steps.map(({ id, start, end }) => [id, { start, end }])),
    changes: [],
  };
}

/** What happened in a cook, for the lasting record. */
export interface CookHistory extends ReturnType<typeof lastingPart> {
  probes: ProbeCurve[];
  announcements: LoggedAnnouncement[];
}

/** The part worth keeping once nobody is watching the cook, with steps when they happened. */
export function lastingPart({ record, steps }: RunningCook) {
  const { id, plan, pins, mode, startedAt, finishedAt } = record;
  // Prep that was started has times, so it is among the steps.
  const timed = new Set(steps.map(({ id }) => id));
  const prep = record.prep.filter(({ id }) => !timed.has(id));
  const { courses, shiftMinutes, marks, planned, pace } = record;
  return {
    ...{ id, plan, pins, mode, startedAt, finishedAt },
    ...(pace !== undefined && { pace }),
    ...{ courses, prep, shiftMinutes, steps, marks, planned },
  };
}
