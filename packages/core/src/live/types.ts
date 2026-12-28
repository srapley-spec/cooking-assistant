/** What a running cook looks like to every screen and assistant (docs/interfaces.md section 2). */
import type { Forecast } from '../probes/forecast.ts';
import type { CONTRACT_VERSION } from '../api-error.ts';
import type { Duration } from '../minutes.ts';
import type { Setting, StepKind } from '../types.ts';

export type CookMode = 'home' | 'away';
export type Mark = 'done' | 'skipped';
export type Actor = 'person' | 'assistant';

export type StepStatus =
  'not-started' | 'due' | 'under-way' | 'done' | 'overdue-unconfirmed' | 'skipped';

export interface MarkRecord {
  mark: Mark;
  at: string;
  /** The person, or "shared" when a shared device did not say who. */
  by: string;
}

/** Keyed by step id. */
export type Marks = Record<string, MarkRecord>;

/** One physical probe watching one step. */
export interface StepProbe {
  number: number;
  label: string;
  target: number;
}

/** The part of a step that the live rules need. A planned step is one of these. */
export interface LiveStep {
  id: string;
  /** Null for a timer someone added during the cook. */
  recipeId: string | null;
  text: string;
  /** What to do when it ends, said aloud and shown in the notification. */
  endText?: string;
  start: string;
  end: string;
  kind: StepKind;
  /** The steps this one waits for. */
  after?: string[];
  /** How long it takes, as planned, and for a hold how long it can last. For re-timing. */
  minutes?: Duration;
  maxMinutes?: number;
  equipment?: string;
  setting?: Setting;
  probes?: StepProbe[];
  allProbes?: boolean;
  method?: string[];
  /** Changed from the recipe by an adaptation for this meal. */
  changed: boolean;
  /** When the probes reached target. Until then the end is only an estimate. */
  reachedAt?: string;
}

export interface CookStep extends LiveStep {
  status: StepStatus;
  marked?: MarkRecord;
  /** Present until a person confirms or undoes what the assistant did. */
  changedBy?: 'assistant';
  changeId?: string;
}

export interface ProbeState {
  number: number;
  label: string;
  /** Null until the first reading arrives. */
  value: number | null;
  at: string | null;
  target: number;
  /** Null when there is no upward trend to forecast from. */
  forecast: Forecast | null;
  stale: boolean;
}

export interface OvenState {
  id: string;
  /** Null when nothing has been reported. */
  reported: (Setting & { on: boolean; at: string }) | null;
  /** Null when no step under way uses this oven. */
  expected: Setting | null;
  /** Null when there is nothing to compare. */
  matches: boolean | null;
}

export interface AlertState {
  id: string;
  text: string;
  due: string;
  /** What said it aloud first: a device, or the kitchen speaker. */
  spokenBy: string | null;
}

/** Something the assistant changed that nobody has confirmed or undone yet. */
export interface PendingChange {
  id: string;
  /** Null when it moved the schedule, which is about no one step. */
  stepId: string | null;
  text: string;
  at: string;
}

export interface CookState {
  v: typeof CONTRACT_VERSION;
  id: string;
  mode: CookMode;
  /** A home cook that has stopped hearing from the house. It behaves as away. */
  degraded: boolean;
  /** Set once the cook has ended. Nothing can change after that. */
  finished: boolean;
  now: string;
  courses: { name: string; serveAt: string }[];
  shiftMinutes: number;
  /** Steps whose time has passed with nobody saying they were done, earliest first. */
  unconfirmed: string[];
  steps: CookStep[];
  probes: ProbeState[];
  ovens: OvenState[];
  alerts: AlertState[];
  speaker: { on: boolean };
  changes: PendingChange[];
  /** What a device with no signal needs to carry the statuses on by itself. */
  rules: OverdueRule;
}

/** What one probe measured in one step, thinned for a plot (GET /cooks/:id/curves). */
export interface ProbeCurve {
  number: number;
  label: string;
  target: number;
  readings: { at: string; value: number }[];
}

export interface ProbeCurves {
  v: typeof CONTRACT_VERSION;
  curves: ProbeCurve[];
}

/** One alert as a device schedules it (GET /cooks/active/alerts, and the bridge). */
export interface DeviceAlert {
  alertId: string;
  at: string;
  title: string;
  body: string;
  /** The sentence to say, or null for a silent notification. */
  speak: string | null;
}

export interface DeviceAlerts {
  v: typeof CONTRACT_VERSION;
  cook: string;
  alerts: DeviceAlert[];
}

/** How long after its time a step counts as passed and not confirmed. Data, not code. */
export interface OverdueRule {
  overdueAfterMinutes: number;
}
