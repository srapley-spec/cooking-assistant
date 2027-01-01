/** What a running cook looks like to every screen and assistant (docs/interfaces.md section 2). */
import type { CONTRACT_VERSION } from '../api-error.ts';
import type { StepIngredient } from '../meal/step-ingredients.ts';
import type { Duration } from '../minutes.ts';
import type { ProbeAim, ProbeHold } from '../probes/arrival.ts';
import type { Forecast } from '../probes/forecast.ts';
import type { HoldSafety } from '../probes/hold-safety.ts';
import type { Clash } from '../timeline/clashes.ts';
import type { AlertTimings, Setting, StepKind } from '../types.ts';

export type CookMode = 'home' | 'away';
export type Mark = 'done' | 'skipped';
export type Actor = 'person' | 'assistant';

export type StepStatus =
  'not-started' | 'due' | 'under-way' | 'done' | 'overdue-unconfirmed' | 'skipped';

/** The time that matters for a step, and whether it had begun. */
export interface StepPlace {
  at: string;
  begun: boolean;
  /** When it was to start and end, which says what follows straight on from it. */
  from?: string;
  until?: string;
}

export interface MarkRecord {
  mark: Mark;
  at: string;
  /** The person, or "shared" when a shared device did not say who. */
  by: string;
  /** Its place just before it was marked, so that a list can keep it there. */
  was?: StepPlace;
}

/** Keyed by step id. */
export type Marks = Record<string, MarkRecord>;

/** Somewhere in the food of a step that a probe can go. */
export interface ProbePlace extends ProbeAim {
  label: string;
  /** A person asked for it during the cook: the recipe does not. */
  added?: true;
  /** A person took its probe out before the food was ready, so it has to be checked by hand. */
  emptied?: true;
}

/** Where a person puts a probe (PUT /cooks/:id/probes/:number). */
export interface ProbePut {
  stepId: string;
  /** Which part of the food. One the step has already, or a new one with a target. */
  label: string;
  target?: number | undefined;
  /** For a new place: the id of a kind of food, or null for one with no rule. */
  food?: string | null | undefined;
}

/** One physical probe watching one step. */
export interface StepProbe extends ProbeAim {
  number: number;
  label: string;
  /** When a person put it there during the cook. */
  since?: string;
  /** It may still say how hot the last thing was, so what it sends does not count yet. */
  settling?: true;
  /** When it had settled. What it sent before that never counts. */
  countsFrom?: string;
}

/** The part of a step that the live rules need. A planned step is one of these. */
export interface LiveStep {
  id: string;
  /** Null for a timer someone added during the cook. */
  recipeId: string | null;
  /** The part of its dish it is about, where the dish has several, such as "Rice". */
  topic?: string;
  text: string;
  /** What to do when it ends, said aloud and shown in the notification. */
  endText?: string;
  start: string;
  end: string;
  kind: StepKind;
  /** The steps this one waits for. */
  after?: string[];
  /** How long it takes. For a hold, `min` is the least it can last. */
  minutes?: Duration;
  /** A hold only: the longest it can last. */
  maxMinutes?: number;
  /** When it must end because of the meal, not because of another step. */
  dueBy?: string;
  equipment?: string;
  setting?: Setting;
  probes?: StepProbe[];
  /** Everywhere to be measured, whether or not a probe is there. */
  places?: ProbePlace[];
  /** It was a timer until a person put a probe in its food, and is one again if that comes out. */
  wasTimer?: { timeSet?: true };
  allProbes?: boolean;
  /** The foods it sears all over, which makes them safe to eat at any temperature. */
  sears?: string[];
  /** The foods its probes are for, whether or not a probe was free for each. */
  foods?: string[];
  method?: string[];
  /** What it uses, scaled to the people eating. Left out when it uses nothing. */
  ingredients?: StepIngredient[];
  /** Changed from the recipe by an adaptation for this meal. */
  changed: boolean;
  /** When the probes reached target. Until then the end is only an estimate. */
  reachedAt?: string;
  /** When every probe still in it had got there, though a part a person emptied has to be checked. */
  restReadyAt?: string;
  /** Someone set when it ends during the cook, so nothing else moves it. */
  timeSet?: true;
}

export interface CookStep extends LiveStep {
  status: StepStatus;
  /** Its start or its end rests on a probe that has not reached its target, so it will move. */
  estimated: boolean;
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
  /** Set when its food is only safe after staying hot for a while. */
  hold?: ProbeHold;
  /** The step it is in now, or was in last. */
  stepId: string;
  /** Null when there is nothing honest to say: "check by hand". */
  forecast: Forecast | null;
  /** How far the forecast is behind the plan, in whole minutes. Negative is ahead. */
  behindMinutes: number | null;
  /** Food being kept hot. Null when it is not, or nobody has set the lowest temperature. */
  holdSafety: HoldSafety | null;
  stale: boolean;
  /** Its last reading was typed in by a person. */
  typed?: true;
  /** Only while it settles in a new place: what it says, which does not count yet. */
  settling?: { value: number | null };
}

/** A probe that is in nothing the cook knows of. Its reading helps to tell which one it is. */
export interface SpareProbe {
  number: number;
  /** Null when it has sent nothing lately. */
  value: number | null;
}

/** A kind of food a probe can be put in, with what makes that food safe. */
export interface FoodKind {
  id: string;
  label: string;
  hold?: ProbeHold;
  /** The lowest its middle may be, where that is the same for everybody. */
  minimum?: number;
  /** Its outside has to be seared all over. */
  sear?: true;
}

export interface OvenState {
  id: string;
  /** Null when nothing has been reported lately. `temperature` is what it is set to. */
  reported: (Setting & { on: boolean; at: string; /** Inside, now. */ measured?: number }) | null;
  /** Null when no step under way uses this oven. */
  expected: Setting | null;
  /** Null when there is nothing to compare. */
  matches: boolean | null;
  /** How it can be set from here. Left out when the house is not asking for orders. */
  control?: OvenControl;
}

/** Why the house cannot set an oven now: no contact, not allowed at the oven, or in use by hand. */
export type OvenBlock = 'unreachable' | 'remote-off' | 'busy';

/**
 * Why an order came to nothing. After `timeout` nobody knows what the oven did, so somebody has
 * to look at it. `not-collected` never left the app.
 */
export type OrderFailure = OvenBlock | 'refused' | 'timeout' | 'not-collected';

/** What a person asks an oven to do (POST /cooks/:id/ovens/:oven). */
export type OvenRequest = { do: 'set'; mode: string; temperature: number } | { do: 'stop' };

export interface OvenControl {
  modes: string[];
  temperature: { min: number; max: number };
  blocked: OvenBlock | null;
  /** The last thing asked of it in this cook. */
  order: OvenOrderState | null;
}

export type OvenOrderState = OvenRequest & {
  id: string;
  at: string;
  status: 'sending' | 'done' | 'failed';
  why?: OrderFailure;
};

export interface AlertState {
  id: string;
  text: string;
  due: string;
  /** The steps it is for, without those already marked. */
  stepIds: string[];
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
  /** It holds only what is done beforehand. It ends by itself when every step is marked. */
  prepOnly: boolean;
  now: string;
  courses: { name: string; serveAt: string }[];
  shiftMinutes: number;
  /** How late the meal will be if nobody moves it, in whole minutes. 0 when it is on time. */
  behindMinutes: number;
  /** How much sooner the meal could be eaten, tried and found to work. Left out when it is not worth moving. */
  soonerMinutes?: number;
  /** What no longer works because of how the cook has gone, ready to show. */
  problems: Clash[];
  /** Steps whose time has passed with nobody saying they were done, earliest first. */
  unconfirmed: string[];
  steps: CookStep[];
  probes: ProbeState[];
  /** The other probes of the kitchen. */
  spareProbes?: SpareProbe[];
  /** What can be said to be on a probe. */
  foodKinds?: FoodKind[];
  ovens: OvenState[];
  alerts: AlertState[];
  speaker: { on: boolean };
  changes: PendingChange[];
  /** What a device with no signal needs to carry the statuses on by itself. */
  rules: OverdueRule & {
    /** The lowest temperature for food kept hot. Null when nobody has set one: say so. */
    hotHolding: { minimum: number } | null;
    /** How alerts are put together, so that a device makes the same ones with the same ids. */
    alerts: Pick<AlertTimings, 'mergeWindowSeconds'> & { title: string };
  };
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
