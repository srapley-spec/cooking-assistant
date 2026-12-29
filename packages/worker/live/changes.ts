/** Everything a person or the assistant can do to a running cook. Pure: record in, record out. */
import { shift, type Actor, type LiveStep, type Mark } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import limits from '../config/limits.json';
import live from '../config/live.json';
import type { Change, LiveRecord } from './record.ts';
import type { RunningCook } from './running.ts';
import { isAfter, later, MINUTE, SECOND } from './time.ts';

/** How the id of a timer someone added begins. */
const ADDED = 'timer-';

export type Settlement = 'confirm' | 'undo';

function findStep(record: LiveRecord, stepId: string): LiveStep {
  const step = record.steps.find(({ id }) => id === stepId);
  if (!step) throw new ApiError('not-found', 'That step is not in this cook.');
  return step;
}

function withStep(record: LiveRecord, step: LiveStep): LiveRecord {
  return { ...record, steps: [...record.steps.filter(({ id }) => id !== step.id), step] };
}

/** Remembers how to put a step back. A person's own change needs no confirming. */
function remember(
  record: LiveRecord,
  actor: Actor,
  change: Omit<Change, 'id' | 'at'>,
  now: string,
): LiveRecord {
  const earlier = record.changes.find(({ stepId }) => stepId === change.stepId);
  const others = record.changes.filter((other) => other !== earlier);
  // A person changing what the assistant did takes it over, so there is nothing left to confirm.
  if (actor === 'person') return { ...record, changes: others };
  // A second change to one step keeps the oldest "before", so undo goes back to a person's own.
  const before = earlier ? earlier.before : change.before;
  const latest = { ...change, before, id: crypto.randomUUID(), at: now };
  return { ...record, changes: [...others, latest] };
}

export interface MarkRequest {
  stepId: string;
  mark: Mark | 'undo';
  by: string;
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
  { stepId, mark, by, at }: MarkRequest,
  now: string,
): LiveRecord {
  findStep(record, stepId);
  const time = markTime(record, at, now);
  const { [stepId]: existing, ...others } = record.marks;
  if (mark === 'undo') return { ...record, marks: others };
  // Two devices both press Done: the first one's time stands.
  if (existing?.mark === mark) return record;
  const marks = { ...others, [stepId]: { mark, at: time, by } };
  return { ...record, marks };
}

/** Moves what has not really started. A hold under way lasts until whatever waits for it. */
function shiftSteps({ record, ...cook }: RunningCook, minutes: number, now: string): LiveStep[] {
  const started = cook.steps.filter(({ start }) => !isAfter(start, now)).map(({ id }) => id);
  const options = { marks: record.marks, underWay: new Set(started) };
  // Stored times are always written the same way, whatever offset a plan used.
  return shift(record.steps, minutes, options).map((step) => ({
    ...step,
    start: later(step.start, 0),
    end: later(step.end, 0),
    ...(step.dueBy !== undefined && { dueBy: later(step.dueBy, 0) }),
  }));
}

export function shiftCook(cook: RunningCook, minutes: number, now: string): LiveRecord {
  const { record } = cook;
  return {
    ...record,
    shiftMinutes: record.shiftMinutes + minutes,
    steps: shiftSteps(cook, minutes, now),
    courses: record.courses.map((course) =>
      isAfter(course.serveAt, now)
        ? { ...course, serveAt: later(course.serveAt, minutes * MINUTE) }
        : course,
    ),
  };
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
  };
  const change = { stepId: timer.id, text, before: null };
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
  const { start } = steps.find(({ id }) => id === timerId) ?? step;
  if (isAfter(start, now)) throw new ApiError('conflict', 'That timer has not started.');
  const changed = withStep(record, {
    ...{ ...step, start, timeSet: true },
    end: later(now, minutes * MINUTE),
  });
  return remember(changed, actor, { stepId: timerId, text: step.text, before: step }, now);
}

/** A change nobody has confirmed or undone yet. */
export function findChange({ changes }: LiveRecord, changeId: string): Change {
  const change = changes.find(({ id }) => id === changeId);
  if (!change) throw new ApiError('not-found', 'That change has already been dealt with.');
  return change;
}

/** Confirms or undoes one thing the assistant did. */
export function settleChange(
  record: LiveRecord,
  changeId: string,
  settlement: Settlement,
): LiveRecord {
  const change = findChange(record, changeId);
  const settled = { ...record, changes: record.changes.filter((other) => other !== change) };
  if (settlement === 'confirm') return settled;
  if (change.before) return withStep(settled, change.before);
  return {
    ...settled,
    steps: record.steps.filter(({ id }) => id !== change.stepId),
    marks: Object.fromEntries(Object.entries(record.marks).filter(([id]) => id !== change.stepId)),
  };
}
