/** What one change did to the times of a cook, and how to take it off again. Pure. */
import type { LiveStep } from '@cooking-assistant/core';
import { distance, moveStep, stepMoves } from './distances.ts';
import type { LiveRecord, Moved, StepMoves } from './record.ts';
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

/**
 * Whether something made later has begun since, so that it really began then. Something made
 * earlier goes back even if its new time has come, because that time was the mistake.
 */
const hasBegun = (time: string, by: number, { at, now }: Since) =>
  by > 0 && isAfter(time, at) && !isAfter(time, now);

/**
 * Takes a move off the plan again, whatever else has moved things since. A step stays where it is
 * if it has been marked, given a time by someone, or really begun since at its later time.
 */
function stepsBack(
  { record, steps: real }: RunningCook,
  moves: StepMoves,
  since: Since,
): LiveStep[] {
  const times = new Map(real.map((step) => [step.id, step]));
  return record.steps.map((step) => {
    const by = moves[step.id];
    // A set time never moves, so one on a step that did was set afterwards.
    if (!by || step.timeSet || record.marks[step.id]) return step;
    const { start, end } = times.get(step.id) ?? step;
    const begun = hasBegun(start, by.start, since) || hasBegun(end, by.end, since);
    return begun ? step : moveStep(step, by, -1);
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
