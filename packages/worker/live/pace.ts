/** What a cook at its own pace changes on the Worker (core `live/pace.ts`). */
import {
  awaitsStart,
  cookTimes,
  jobsOf,
  notSeared,
  omit,
  runsByItself,
  type CookTimes,
  type LiveStep,
  type OverdueRule,
  type ProbeReadings,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import timings from '../config/alerts.json';
import live from '../config/live.json';
import type { LiveRecord } from './record.ts';
import { later, MINUTE } from './time.ts';
import { withStep } from './without.ts';

type Paced = Pick<LiveRecord, 'pace'>;

export const isOwnPace = ({ pace }: Paced): boolean => pace === 'own';

/** How a step's status is told, for this cook. */
export const statusRule = ({ pace = 'clock' }: Paced): OverdueRule => ({
  overdueAfterMinutes: live.overdueAfterMinutes,
  pace,
});

/** How this cook's alerts are put together. */
export const alertRule = ({ pace = 'clock' }: Paced) => ({ ...timings, pace });

/** Whether nothing about a step may happen yet, because nobody has begun it. */
export const isNotBegun = (step: LiveStep, record: Paced): boolean =>
  awaitsStart(step, record.pace);

/** What marks a step as begun now, where a cook at its own pace needs it said. */
export const begunNow = (record: Paced, now: string): { start?: string; startedAt?: string } =>
  isOwnPace(record) ? { start: now, startedAt: now } : {};

/**
 * The order a cook at its own pace is listed in, which never changes whatever is started or
 * finished: as its recipe is written. A timer added later comes first, where it will be seen.
 * A cook with no such list keeps its jobs as they were planned.
 */
export function plannedOrder<S extends LiveStep>(steps: readonly S[], record: LiveRecord): S[] {
  const places = new Map(
    (record.listed ?? jobOrder(steps, record)).map((id, index) => [id, index]),
  );
  return steps.toSorted((a, b) => (places.get(a.id) ?? -1) - (places.get(b.id) ?? -1));
}

function jobOrder(steps: readonly LiveStep[], record: LiveRecord): string[] {
  // Only what says which job a step is in, so that a mark's own record of its place is left out.
  const asPlanned = steps.map(({ id, kind, recipeId, after, topic, start, end }) => ({
    ...{ id, kind, recipeId, start, end },
    ...(after && { after }),
    ...(topic !== undefined && { topic }),
    ...record.planned[id],
  }));
  return jobsOf(asPlanned).flatMap((job) => job.steps.map(({ id }) => id));
}

/**
 * When each step of a cook at its own pace happens: each by itself, since nothing there waits for
 * the clock or for another step. A step nobody has begun or finished stays as it was planned.
 */
export function ownTimes(record: LiveRecord, readings: ProbeReadings, now: string): CookTimes {
  const alone = record.steps.map((step) => {
    if (awaitsStart(step, record.pace) && !record.marks[step.id]) return null;
    return cookTimes({ ...record, steps: [omit(step, ['after'])] }, readings, now);
  });
  const timed = alone.flatMap((times) => times?.steps ?? []);
  const when = new Map(timed.map(({ id, start, end }) => [id, { start, end }]));
  return {
    steps: record.steps.map((step) => ({ ...step, ...when.get(step.id) })),
    estimated: new Set(alone.flatMap((times) => [...(times?.estimated ?? [])])),
    unprompted: Object.fromEntries(
      alone.flatMap((times) => Object.entries(times?.unprompted ?? {})),
    ),
    behindMinutes: 0,
    // Nothing clashes where nothing is timed together, but food still has to be safe.
    problems: notSeared(record.steps, record.marks),
  };
}

export interface StartRequest {
  stepId: string;
  /** False takes the start back, as if nobody had pressed it. */
  start: boolean;
}

/** As long as the recipe says. A hold is planned to last until what follows, which is no guide. */
const length = ({ kind, minutes, start, end }: LiveStep): number => {
  const said = kind === 'hold' ? minutes?.min : minutes?.planned;
  return said === undefined ? Date.parse(end) - Date.parse(start) : said * MINUTE;
};

/**
 * Begins a timer, a hold or a roast from now, or takes that back. A timer then ends when its
 * length is up, whatever else happens. Starting it again begins it again.
 */
export function startStep(record: LiveRecord, { stepId, start }: StartRequest, now: string) {
  if (!isOwnPace(record)) {
    throw new ApiError('conflict', 'This cook runs by the clock, so its timers start themselves.');
  }
  const step = record.steps.find(({ id }) => id === stepId);
  if (!step) throw new ApiError('not-found', 'That step is not in this cook.');
  if (!runsByItself(step)) throw new ApiError('invalid', 'Only a timer or a roast can be started.');
  if (record.marks[stepId]) throw new ApiError('conflict', 'That step is already finished.');
  // What a probe said before this was about something else, or about a start that was taken back.
  const rest = omit(step, ['startedAt', 'timeSet', 'reachedAt', 'restReadyAt']);
  if (!start) return withStep(record, rest);
  return withStep(record, {
    ...rest,
    start: now,
    end: later(now, length(step)),
    startedAt: now,
    // A roast ends when its probe says, so only a timer's end is settled.
    ...(step.kind !== 'probe' && { timeSet: true as const }),
  });
}
