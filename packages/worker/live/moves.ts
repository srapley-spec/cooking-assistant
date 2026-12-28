/** What one change did to the times of a cook, and how to take it off again. Pure. */
import type { LiveStep } from '@cooking-assistant/core';
import type { LiveRecord, Moved, StepMove } from './record.ts';
import type { RunningCook } from './running.ts';
import { isAfter, later } from './time.ts';

type Timed = Pick<LiveRecord, 'steps' | 'courses' | 'shiftMinutes'>;

const distance = (from: string, to: string) => Date.parse(to) - Date.parse(from);

const stepMove = (before: LiveStep, after: LiveStep): StepMove => ({
  start: distance(before.start, after.start),
  end: distance(before.end, after.end),
  dueBy: before.dueBy && after.dueBy ? distance(before.dueBy, after.dueBy) : 0,
});

export function movesBetween(before: Timed, after: Timed): Moved {
  const now = new Map(after.steps.map((step) => [step.id, step]));
  const steps = before.steps.flatMap((step) => {
    const by = stepMove(step, now.get(step.id) ?? step);
    return Object.values(by).some((far) => far !== 0) ? [[step.id, by] as const] : [];
  });
  return {
    steps: Object.fromEntries(steps),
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

function stepBack(step: LiveStep, { start, end, dueBy }: StepMove): LiveStep {
  return {
    ...step,
    start: later(step.start, -start),
    end: later(step.end, -end),
    ...(step.dueBy !== undefined && { dueBy: later(step.dueBy, -dueBy) }),
  };
}

/**
 * Takes a move off the plan again, whatever else has moved things since. A step stays where it is
 * if it has been marked, given a time by someone, or really begun since at its later time.
 */
export function moveBack(
  { record, steps: real }: RunningCook,
  { steps, courses, minutes }: Moved,
  since: Since,
): LiveRecord {
  const times = new Map(real.map((step) => [step.id, step]));
  const back = (step: LiveStep): LiveStep => {
    const by = steps[step.id];
    // A set time never moves, so one on a step that did was set afterwards.
    if (!by || step.timeSet || record.marks[step.id]) return step;
    const { start, end } = times.get(step.id) ?? step;
    const begun = hasBegun(start, by.start, since) || hasBegun(end, by.end, since);
    return begun ? step : stepBack(step, by);
  };
  return {
    ...record,
    shiftMinutes: record.shiftMinutes - minutes,
    steps: record.steps.map(back),
    // Undoing another change must not bring the move back with it.
    changes: record.changes.map(({ before, ...change }) => ({
      ...change,
      before: before.step ? { ...before, step: back(before.step) } : before,
    })),
    courses: record.courses.map((course, index) => {
      const by = courses[index] ?? 0;
      return by === 0 || hasBegun(course.serveAt, by, since)
        ? course
        : { ...course, serveAt: later(course.serveAt, -by) };
    }),
  };
}
