import type { ChosenOption } from '../meal/choose.ts';
import type { StepIngredient } from '../meal/step-ingredients.ts';
import type { Notice } from '../meal/notices.ts';
import type { Duration } from '../minutes.ts';
import type { Failed } from '../problem.ts';
import type { ProbeHold } from '../probes/arrival.ts';
import type { Probe, Setting, Step, StepKind } from '../types.ts';

export type PrepTime = 'day-before' | 'morning';

export interface AssignedProbe extends Probe {
  /** Set when its food is only safe after staying hot for a while. */
  hold?: ProbeHold;
  /** Which physical probe. `null` when every probe is already in use. */
  number: number | null;
}

/** One row of a plan, before it has a time. */
export interface PlannedStep {
  /** `dish/part/step`, with `.2` for a second batch. Unique in the plan, and the same every time. */
  id: string;
  /** `null` for a row that belongs to no recipe. */
  recipeId: string | null;
  dishId: string | null;
  courseId: string | null;
  /** The step in its recipe, or the row in the plan. */
  stepId: string;
  /** The part of its dish it is about, where the dish has several, such as "Rice". */
  topic?: string;
  text: string;
  detail: string[];
  /** What it uses, scaled to the people eating. Left out when it uses nothing. */
  ingredients?: StepIngredient[];
  endText?: string;
  kind: StepKind;
  minutes: Duration;
  /** A hold only: the longest it can last. */
  maxMinutes?: number;
  /** The kitchen's own name for it, which may differ from the recipe's when one piece stands in. */
  equipment?: string;
  setting?: Setting;
  /** Set when only the people who chose these options have this step. */
  options: ChosenOption[];
  probes: AssignedProbe[];
  allProbes: boolean;
  /** The foods it sears all over, as keys of the food-safety table. */
  sears?: string[];
  batch?: { number: number; of: number; label: string };
  /** The ids of the steps that must finish first. Some may be on the prep list. */
  after: string[];
  /** An adaptation changed this step for this meal. */
  changed: boolean;
  /** How sure the recipe is about it. */
  certainty: NonNullable<Step['status']>;
}

export interface TimelineStep extends PlannedStep {
  start: string;
  end: string;
  /** When it must end because of the meal, not because of another step. */
  dueBy?: string;
  /** Its time depends on a probe, so it is a forecast. */
  estimated: boolean;
}

/** A row to be done at some point beforehand. It has a length and an order, but no time. */
export interface PrepStep extends PlannedStep {
  when: PrepTime;
}

export interface Timeline {
  /** In time order. */
  steps: TimelineStep[];
  /** In the order to do them, day before first. */
  prep: PrepStep[];
  /**
   * When some of what is timed could be done instead, the day before first. It stays the same once
   * the plan does so. Missing from an answer saved before there was a choice.
   */
  canGetAhead?: PrepTime[];
  notices: Notice[];
}

export type TimelineResult = { ok: true; timeline: Timeline } | Failed;
