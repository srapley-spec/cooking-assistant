/** Everything a person or the assistant can do to a running cook. Pure: record in, record out. */
import {
  shift,
  type Actor,
  type LiveStep,
  type Mark,
  type MarkRecord,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import limits from '../config/limits.json';
import live from '../config/live.json';
import wording from '../config/wording.json';
import { moveBack, movesBetween } from './moves.ts';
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

function withMark(record: LiveRecord, stepId: string, mark: MarkRecord | null): LiveRecord {
  const others = Object.fromEntries(Object.entries(record.marks).filter(([id]) => id !== stepId));
  return { ...record, marks: mark ? { ...others, [stepId]: mark } : others };
}

/** Remembers how to put a step back. A person's own change needs no confirming. */
function remember(
  record: LiveRecord,
  actor: Actor,
  change: Omit<Change, 'id' | 'at'> & { stepId: string },
  now: string,
): LiveRecord {
  const earlier = record.changes.find(({ stepId }) => stepId === change.stepId);
  const others = record.changes.filter((other) => other !== earlier);
  // A person changing what the assistant did takes it over, so there is nothing left to confirm.
  if (actor === 'person') return { ...record, changes: others };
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
  now: string,
): LiveRecord {
  const { text } = findStep(record, stepId);
  const time = markTime(record, at, now);
  const existing = record.marks[stepId] ?? null;
  // Two devices both press Done: the first one's time stands.
  const isSame = mark === 'undo' ? !existing : existing?.mark === mark;
  if (isSame && actor === 'assistant') return record;
  const change = { stepId, text, before: { mark: existing } };
  if (isSame) return remember(record, actor, change, now);
  const marked = withMark(record, stepId, mark === 'undo' ? null : { mark, at: time, by });
  return remember(marked, actor, change, now);
}

/**
 * Moves what has not really started. A hold under way lasts until whatever waits for it, unless
 * someone set when it ends.
 */
function shiftSteps({ record, ...cook }: RunningCook, minutes: number, now: string): LiveStep[] {
  const started = cook.steps.filter(({ start }) => !isAfter(start, now)).map(({ id }) => id);
  const set = record.steps.filter(({ timeSet }) => timeSet).map(({ id }) => [id, true] as const);
  const options = {
    marks: { ...Object.fromEntries(set), ...record.marks },
    underWay: new Set(started),
  };
  // Stored times are always written the same way, whatever offset a plan used.
  return shift(record.steps, minutes, options).map((step) => ({
    ...step,
    start: later(step.start, 0),
    end: later(step.end, 0),
    ...(step.dueBy !== undefined && { dueBy: later(step.dueBy, 0) }),
  }));
}

function moveSchedule(cook: RunningCook, minutes: number, now: string): LiveRecord {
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

function describeMove(minutes: number): string {
  const text = minutes < 0 ? wording.movedEarlier : wording.movedLater;
  return text.replace('{minutes}', String(Math.abs(minutes)));
}

/** Each move is its own change, so undoing one leaves the others as they are. */
export function shiftCook(
  cook: RunningCook,
  { minutes, actor }: { minutes: number; actor: Actor },
  now: string,
): LiveRecord {
  const moved = moveSchedule(cook, minutes, now);
  if (actor === 'person' || minutes === 0) return moved;
  const text = describeMove(minutes);
  const before = { moved: movesBetween(cook.record, moved) };
  const change = { id: crypto.randomUUID(), stepId: null, text, at: now, before };
  return { ...moved, changes: [...moved.changes, change] };
}

export function addTimer(
  record: LiveRecord,
  { text, minutes, actor }: { text: string; minutes: number; actor: Actor },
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
  const change = { stepId: timer.id, text, before: { step: null } };
  return { record: remember(withStep(record, timer), actor, change, now), timer };
}

/** Makes a running timer end the given number of minutes from now. */
export function changeTimer(
  { record, steps }: RunningCook,
  { timerId, minutes, actor }: { timerId: string; minutes: number; actor: Actor },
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
  return remember(changed, actor, { stepId: timerId, text: step.text, before: { step } }, now);
}

/** Confirms or undoes one thing the assistant did. */
export function settleChange(
  cook: RunningCook,
  changeId: string,
  settlement: Settlement,
  now: string,
): LiveRecord {
  const { record } = cook;
  const change = record.changes.find(({ id }) => id === changeId);
  if (!change) throw new ApiError('not-found', 'That change has already been dealt with.');
  const settled = { ...record, changes: record.changes.filter((other) => other !== change) };
  if (settlement === 'confirm') return settled;
  return putBack({ ...cook, record: settled }, change, now);
}

function putBack(cook: RunningCook, { stepId, before, at }: Change, now: string): LiveRecord {
  const record = before.moved ? moveBack(cook, before.moved, { at, now }) : cook.record;
  if (stepId === null) return record;
  if (before.step === null) {
    const steps = record.steps.filter(({ id }) => id !== stepId);
    return { ...withMark(record, stepId, null), steps };
  }
  const stepped = before.step ? withStep(record, before.step) : record;
  return before.mark === undefined ? stepped : withMark(stepped, stepId, before.mark);
}
