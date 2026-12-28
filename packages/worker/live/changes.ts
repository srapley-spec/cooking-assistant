/** Everything a person or the assistant can do to a running cook. Pure: record in, record out. */
import {
  isWaitingForProbe,
  shift,
  startAfterEnd,
  type Actor,
  type LiveStep,
  type Mark,
  type MarkRecord,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import limits from '../config/limits.json';
import live from '../config/live.json';
import wording from '../config/wording.json';
import type { Change, LiveRecord } from './record.ts';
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

/** How much later each step now starts, in milliseconds, by step id. */
function pushes(before: LiveStep[], after: LiveStep[]): Record<string, number> {
  const was = new Map(before.map(({ id, start }) => [id, Date.parse(start)]));
  const by = after.map(({ id, start }) => [id, Date.parse(start) - (was.get(id) ?? 0)] as const);
  return Object.fromEntries(by.filter(([, late]) => late > 0));
}

function sum(some: Record<string, number> = {}, more: Record<string, number> = {}) {
  const ids = new Set([...Object.keys(some), ...Object.keys(more)]);
  return Object.fromEntries([...ids].map((id) => [id, (some[id] ?? 0) + (more[id] ?? 0)]));
}

/** Takes a push off again, whatever else has moved the step since. A marked step stays put. */
function pullBack(record: LiveRecord, pushedBy: Record<string, number> = {}): LiveRecord {
  const steps = record.steps.map((step) => {
    const late = pushedBy[step.id];
    if (!late || record.marks[step.id]) return step;
    return { ...step, start: later(step.start, -late), end: later(step.end, -late) };
  });
  return { ...record, steps };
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
  const pushedBy = sum(earlier?.before.pushedBy, change.before.pushedBy);
  const before = { ...change.before, ...earlier?.before, pushedBy };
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
  const step = findStep(record, stepId);
  const time = markTime(record, at, now);
  const existing = record.marks[stepId] ?? null;
  // Two devices both press Done: the first one's time stands.
  const isSame = mark === 'undo' ? !existing : existing?.mark === mark;
  if (isSame && actor === 'assistant') return record;
  const change = { stepId, text: step.text, before: { mark: existing } };
  if (isSame) return remember(record, actor, change, now);
  const marked = withMark(record, stepId, mark === 'undo' ? null : { mark, at: time, by });
  if (mark === 'undo' || !isWaitingForProbe(step)) return remember(marked, actor, change, now);
  // Someone checked by hand, so this is when it really ended.
  const steps = startAfterEnd(record.steps, marked.marks, { stepId, endedAt: time });
  const before = { ...change.before, pushedBy: pushes(record.steps, steps) };
  return remember({ ...marked, steps }, actor, { ...change, before }, now);
}

/** Moves what has not started. A hold under way lasts until whatever waits for it. */
function shiftSteps({ steps, marks }: LiveRecord, minutes: number, now: string): LiveStep[] {
  const [next] = steps
    .filter(({ start }) => isAfter(start, now))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  if (!next) return steps;
  // Stored times are always written the same way, whatever offset a plan used.
  return shift(steps, minutes, { fromStepId: next.id, marks }).map((step) => ({
    ...step,
    start: later(step.start, 0),
    end: later(step.end, 0),
  }));
}

function moveSchedule(record: LiveRecord, minutes: number, now: string): LiveRecord {
  return {
    ...record,
    shiftMinutes: record.shiftMinutes + minutes,
    steps: shiftSteps(record, minutes, now),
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
  record: LiveRecord,
  { minutes, actor }: { minutes: number; actor: Actor },
  now: string,
): LiveRecord {
  const moved = moveSchedule(record, minutes, now);
  if (actor === 'person' || minutes === 0) return moved;
  const text = describeMove(minutes);
  const before = { movedMinutes: minutes };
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
  record: LiveRecord,
  { timerId, minutes, actor }: { timerId: string; minutes: number; actor: Actor },
  now: string,
): LiveRecord {
  const step = findStep(record, timerId);
  if (step.kind !== 'fixed' && step.kind !== 'hold') {
    throw new ApiError('invalid', 'Only a timer can be given a new time.');
  }
  if (record.marks[timerId]) throw new ApiError('conflict', 'That timer is already finished.');
  if (isAfter(step.start, now)) throw new ApiError('conflict', 'That timer has not started.');
  const changed = withStep(record, { ...step, end: later(now, minutes * MINUTE) });
  return remember(changed, actor, { stepId: timerId, text: step.text, before: { step } }, now);
}

/** Confirms or undoes one thing the assistant did. */
export function settleChange(
  record: LiveRecord,
  changeId: string,
  settlement: Settlement,
  now: string,
): LiveRecord {
  const change = record.changes.find(({ id }) => id === changeId);
  if (!change) throw new ApiError('not-found', 'That change has already been dealt with.');
  const settled = { ...record, changes: record.changes.filter((other) => other !== change) };
  if (settlement === 'confirm') return settled;
  return putBack(settled, change, now);
}

function putBack(from: LiveRecord, { stepId, before }: Change, now: string): LiveRecord {
  if (before.movedMinutes) return moveSchedule(from, -before.movedMinutes, now);
  if (stepId === null) return from;
  const record = pullBack(from, before.pushedBy);
  if (before.step === null) {
    const steps = record.steps.filter(({ id }) => id !== stepId);
    return { ...withMark(record, stepId, null), steps };
  }
  const stepped = before.step ? withStep(record, before.step) : record;
  return before.mark === undefined ? stepped : withMark(stepped, stepId, before.mark);
}
