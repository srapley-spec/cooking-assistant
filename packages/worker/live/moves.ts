/** What one change did to the times of a cook, and how to take it off again. Pure. */
import type { LiveStep } from '@cooking-assistant/core';
import { distance, moveStep, stepMoves } from './distances.ts';
import type { LiveRecord, Moved, StepMove, StepMoves } from './record.ts';
import type { RunningCook } from './running.ts';
import { isAfter, later } from './time.ts';
import { retime, without } from './without.ts';

export function movesBetween(before: LiveRecord, after: LiveRecord): Moved {
  const beneath = before.changes.flatMap((change) => {
    const same = after.changes.find(({ id }) => id === change.id);
    if (change.stepId === null || !same) return [];
    const moves = stepMoves(without(before, change).steps, without(after, same).steps);
    return [[change.stepId, moves] as const];
  });
  return {
    steps: stepMoves(before.steps, after.steps),
    beneath: Object.fromEntries(beneath),
    courses: before.courses.map(({ serveAt }, index) =>
      distance(serveAt, after.courses[index]?.serveAt ?? serveAt),
    ),
    minutes: after.shiftMinutes - before.shiftMinutes,
  };
}

interface Since {
  /** When the move was made. */
  at: string;
  now: string;
}

interface Begun {
  /** When the step really starts, or did. */
  start: string;
  since: Since;
}

/**
 * Whether something made later has begun since, so that it really began then. Something made
 * earlier goes back even if its new time has come, because that time was the mistake.
 */
const hasBegun = (time: string, by: number, { at, now }: Since) =>
  by > 0 && isAfter(time, at) && !isAfter(time, now);

const latest = (...times: string[]) => times.reduce((a, b) => (isAfter(b, a) ? b : a));

/**
 * Takes a move off one step. One that began because its later time came keeps that start. A hold
 * still gives back what is left of its extra time, but never ends in the past.
 */
function stepBack(step: LiveStep, by: StepMove, { start, since }: Begun): LiveStep {
  const { now } = since;
  // Begun at any other time, it was let go or held up by another step, not by this move.
  const isKept = hasBegun(start, by.start, since) && distance(start, step.start) === 0;
  if (isKept && step.kind !== 'hold') return moveStep(step, { ...by, start: 0, end: 0 }, -1);
  const back = moveStep(step, isKept ? { ...by, start: 0 } : by, -1);
  const isHeld = step.kind === 'hold' && !isAfter(start, now);
  const soonest = isAfter(step.end, now) ? now : step.end;
  return { ...back, end: latest(back.end, back.start, ...(isHeld ? [soonest] : [])) };
}

/** Takes a move off the plan again, whatever else has moved things since. */
function stepsBack(
  { record, steps: real }: RunningCook,
  moves: StepMoves,
  since: Since,
): LiveStep[] {
  const starts = new Map(real.map(({ id, start }) => [id, start]));
  return record.steps.map((step) => {
    const by = moves[step.id];
    // A set time never moves, so one on a step that did was set afterwards.
    if (!by || step.timeSet) return step;
    return stepBack(step, by, { start: starts.get(step.id) ?? step.start, since });
  });
}

export function moveBack(cook: RunningCook, moved: Moved, since: Since): LiveRecord {
  const { record } = cook;
  return {
    ...retime(cook, (one, beneath) => {
      const instead = beneath === null ? undefined : moved.beneath[beneath];
      return stepsBack(one, instead ?? moved.steps, since);
    }),
    shiftMinutes: record.shiftMinutes - moved.minutes,
    courses: record.courses.map((course, index) => {
      const by = moved.courses[index] ?? 0;
      return by === 0 || hasBegun(course.serveAt, by, since)
        ? course
        : { ...course, serveAt: later(course.serveAt, -by) };
    }),
  };
}
