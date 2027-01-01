/** Everything a person or the assistant can do to a running cook. Pure: record in, record out. */
import { placeAmong, shift, type Actor, type LiveStep, type Mark } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import limits from '../config/limits.json';
import live from '../config/live.json';
import wording from '../config/wording.json';
import { moveBack, movesBetween } from './moves.ts';
import { begunNow, isNotBegun, statusRule } from './pace.ts';
import type { Change, LiveRecord } from './record.ts';
import type { ReadingStore } from './readings.ts';
import { running, type RunningCook } from './running.ts';
import { dropChange, retime, withMark, without, withStep } from './without.ts';
import { isAfter, later, MINUTE, SECOND } from './time.ts';

/** How the id of a timer someone added begins. */
const ADDED = 'timer-';

export type Settlement = 'confirm' | 'undo';

export function findStep({ steps }: Pick<LiveRecord, 'steps'>, stepId: string): LiveStep {
  const step = steps.find(({ id }) => id === stepId);
  if (!step) throw new ApiError('not-found', 'That step is not in this cook.');
  return step;
}

/** Remembers how to put a step back. A person's own change needs no confirming. */
function remember(
  record: LiveRecord,
  actor: Actor,
  change: Omit<Change, 'id' | 'at'> & { stepId: string },
  now: string,
): LiveRecord {
  const earlier = record.changes.find(({ stepId }) => stepId === change.stepId);
  // A person changing what the assistant did takes it over, so there is nothing left to confirm.
  if (actor === 'person') return earlier ? dropChange(record, earlier, 'kept') : record;
  const others = record.changes.filter((other) => other !== earlier);
  // A second change to one step keeps the oldest "before", so undo goes back to a person's own.
  const before = { ...change.before, ...earlier?.before };
  const latest = { ...change, before, id: crypto.randomUUID(), at: now };
  return { ...record, changes: [...others, latest] };
}

export interface MarkRequest {
  stepId: string;
  mark: Mark | 'undo';
  by: string;
  actor: Actor;
  /** When it was really done, for a mark made without signal and sent later. */
  at?: string | undefined;
}

function markTime(record: LiveRecord, at: string | undefined, now: string): string {
  if (at === undefined) return now;
  if (isAfter(at, later(now, live.clockToleranceSeconds * SECOND))) {
    throw new ApiError('invalid', 'at: That time has not come yet.');
  }
  if (isAfter(record.startedAt, at)) throw new ApiError('invalid', 'at: That is before the cook.');
  return new Date(at).toISOString();
}

export function markStep(
  record: LiveRecord,
  { stepId, mark, by, actor, at }: MarkRequest,
  { now, readings }: { now: string; readings: Pick<ReadingStore, 'thinned'> },
): LiveRecord {
  const { text } = findStep(record, stepId);
  const time = markTime(record, at, now);
  const existing = record.marks[stepId] ?? null;
  // Two devices both press Done: the first one's time stands.
  const isSame = mark === 'undo' ? !existing : existing?.mark === mark;
  if (isSame && actor === 'assistant') return record;
  const change = { stepId, text, before: { mark: existing } };
  if (isSame) return remember(record, actor, change, now);
  // As it was when it was done, which can be some time ago for a mark made without signal.
  const cook = running(record, readings, time);
  const was = existing?.was ?? placeAmong(findStep(cook, stepId), cook, time, statusRule(record));
  const marked = withMark(record, stepId, mark === 'undo' ? null : { mark, at: time, by, was });
  return remember(marked, actor, change, now);
}

/**
 * Moves what has not really started. A hold under way lasts until whatever waits for it, unless
 * someone set when it ends.
 */
function shiftSteps({ record, ...cook }: RunningCook, minutes: number, now: string): LiveStep[] {
  const started = cook.steps.filter(({ start }) => !isAfter(start, now)).map(({ id }) => id);
  const real = new Map(cook.steps.map(({ id, start }) => [id, start]));
  // One that began sooner than planned is moved from when it did, or it could not end any sooner.
  const steps = record.steps.map((step) => {
    const start = real.get(step.id) ?? step.start;
    const beganSooner = step.kind === 'hold' && !isAfter(start, now) && isAfter(step.start, start);
    return beganSooner && !record.marks[step.id] ? { ...step, start } : step;
  });
  const set = record.steps.filter(({ timeSet }) => timeSet).map(({ id }) => [id, true] as const);
  const options = {
    marks: { ...Object.fromEntries(set), ...record.marks },
    underWay: new Set(started),
  };
  // Stored times are always written the same way, whatever offset a plan used.
  return shift(steps, minutes, options).map((step) => ({
    ...step,
    start: later(step.start, 0),
    end: later(step.end, 0),
    ...(step.dueBy !== undefined && { dueBy: later(step.dueBy, 0) }),
  }));
}

function moveSchedule(cook: RunningCook, minutes: number, now: string): LiveRecord {
  const { record } = cook;
  return {
    ...retime(cook, (one) => shiftSteps(one, minutes, now)),
    shiftMinutes: record.shiftMinutes + minutes,
    courses: record.courses.map((course) =>
      isAfter(course.serveAt, now)
        ? { ...course, serveAt: later(course.serveAt, minutes * MINUTE) }
        : course,
    ),
  };
}

function describeMove(minutes: number): string {
  const text = minutes < 0 ? wording.movedEarlier : wording.movedLater;
  return text.replace('{minutes}', String(Math.abs(minutes)));
}

export interface ScheduleMove {
  minutes: number;
  actor: Actor;
}

/** Each move is its own change, so undoing one leaves the others as they are. */
export function shiftCook(
  cook: RunningCook,
  { minutes, actor }: ScheduleMove,
  now: string,
): LiveRecord {
  const moved = moveSchedule(cook, minutes, now);
  if (actor === 'person' || minutes === 0) return moved;
  const text = describeMove(minutes);
  const before = { moved: movesBetween(cook.record, moved) };
  const change = { id: crypto.randomUUID(), stepId: null, text, at: now, before };
  return { ...moved, changes: [...moved.changes, change] };
}

/** The ids of the steps with other times, compared at one moment: a late step's times follow the clock. */
export function stepsMoved(before: RunningCook, after: RunningCook): string[] {
  const was = new Map(before.steps.map((step) => [step.id, step]));
  return after.steps
    .filter(({ id, start, end }) => start !== was.get(id)?.start || end !== was.get(id)?.end)
    .map(({ id }) => id);
}

export interface NewTimer {
  text: string;
  minutes: number;
  actor: Actor;
}

export function addTimer(
  record: LiveRecord,
  { text, minutes, actor }: NewTimer,
  now: string,
): { record: LiveRecord; timer: LiveStep } {
  const added = record.steps.filter(({ id }) => id.startsWith(ADDED) && !record.marks[id]);
  if (added.length >= limits.maxAddedTimers) {
    throw new ApiError('conflict', 'There are too many timers already. Finish one first.');
  }
  const timer: LiveStep = {
    id: `${ADDED}${crypto.randomUUID()}`,
    recipeId: null,
    text,
    endText: text,
    start: now,
    end: later(now, minutes * MINUTE),
    kind: 'fixed',
    changed: false,
    // Adding a timer is starting it, whoever sets the pace.
    ...begunNow(record, now),
  };
  const change = { stepId: timer.id, text, before: { step: null } };
  return { record: remember(withStep(record, timer), actor, change, now), timer };
}

export interface TimerChange {
  timerId: string;
  minutes: number;
  actor: Actor;
}

/** Makes a running timer end the given number of minutes from now. */
export function changeTimer(
  { record, steps }: RunningCook,
  { timerId, minutes, actor }: TimerChange,
  now: string,
): LiveRecord {
  const step = findStep(record, timerId);
  if (step.kind !== 'fixed' && step.kind !== 'hold') {
    throw new ApiError('invalid', 'Only a timer can be given a new time.');
  }
  if (record.marks[timerId]) throw new ApiError('conflict', 'That timer is already finished.');
  // At the cook's own pace, giving a waiting timer a time is starting it: it must ring.
  const begun = isNotBegun(step, record) ? begunNow(record, now) : {};
  const { start } = { ...(steps.find(({ id }) => id === timerId) ?? step), ...begun };
  if (isAfter(start, now)) throw new ApiError('conflict', 'That timer has not started.');
  const changed = withStep(record, {
    ...{ ...step, ...begun, start, timeSet: true },
    end: later(now, minutes * MINUTE),
  });
  return remember(changed, actor, { stepId: timerId, text: step.text, before: { step } }, now);
}

/** A change nobody has confirmed or undone yet. */
export function findChange({ changes }: LiveRecord, changeId: string): Change {
  const change = changes.find(({ id }) => id === changeId);
  if (!change) throw new ApiError('not-found', 'That change has already been dealt with.');
  return change;
}

/** Confirms or undoes one thing the assistant did. */
export function settleChange(
  cook: RunningCook,
  changeId: string,
  settlement: Settlement,
  now: string,
): LiveRecord {
  const { record } = cook;
  const change = findChange(record, changeId);
  if (settlement === 'confirm') return dropChange(record, change, 'kept');
  const undone = without(record, change);
  const { at, before } = change;
  return before.moved ? moveBack(cook.asIf(undone), before.moved, { at, now }) : undone;
}
