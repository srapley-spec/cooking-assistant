/** How much sooner a meal running early could be eaten, found by trying it. Pure. */
import {
  problemName,
  spareMinutes,
  type Clash,
  type CookState,
  type LiveStep,
} from '@cooking-assistant/core';
import live from '../config/live.json';
import { shiftCook } from './changes.ts';
import type { RunningCook } from './running.ts';
import { isAfter, MINUTE } from './time.ts';

const length = ({ start, end }: LiveStep) => (Date.parse(end) - Date.parse(start)) / MINUTE;

/** Whether anything is newly broken, or further out than it was. */
function hasWorseProblem(before: readonly Clash[], after: readonly Clash[]): boolean {
  const known = new Map(before.map((problem) => [problemName(problem), problem.minutes ?? 0]));
  return after.some(
    (problem) => (problem.minutes ?? 0) > (known.get(problemName(problem)) ?? -Infinity),
  );
}

/** Whether the plan holds after a move: nothing late, broken, begun in the past or cut short. */
function holds(before: RunningCook, after: RunningCook, now: string): boolean {
  if (after.times.behindMinutes > 0) return false;
  if (hasWorseProblem(before.times.problems, after.times.problems)) return false;
  const was = new Map(before.steps.map((step) => [step.id, step]));
  return after.steps
    .filter(({ id }) => !after.marks[id])
    .every((step) => {
      const old = was.get(step.id) ?? step;
      if (isAfter(old.start, now) && isAfter(now, step.start)) return false;
      const least = Math.min(step.minutes?.planned ?? 0, length(old));
      return step.kind !== 'hold' || length(step) >= least;
    });
}

/** Zero when nothing worth moving the meal for would work. */
export function soonerMinutes(
  cook: RunningCook,
  state: Pick<CookState, 'steps' | 'probes' | 'now'>,
): number {
  const { fewestMinutes, mostMinutes, stepMinutes } = live.sooner;
  if (cook.record.finishedAt !== null || cook.times.behindMinutes > 0) return 0;
  const most = Math.min(mostMinutes, spareMinutes(state));
  const { now } = state;
  for (
    let minutes = Math.floor(most / stepMinutes) * stepMinutes;
    minutes >= fewestMinutes;
    minutes -= stepMinutes
  ) {
    const moved = cook.asIf(shiftCook(cook, { minutes: -minutes, actor: 'person' }, now));
    if (holds(cook, moved, now)) return minutes;
  }
  return 0;
}
