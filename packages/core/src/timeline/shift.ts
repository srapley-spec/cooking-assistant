import { lookup } from '../lookup.ts';
import { addMinutes, toMs } from '../time.ts';
import type { TimelineStep } from './types.ts';

export interface ShiftOptions {
  /** The first step to move. Everything starting before it stays. Omit to move everything. */
  fromStepId?: string | undefined;
  /** What has been marked, by step id. A marked step never moves. */
  marks?: Readonly<Record<string, unknown>> | undefined;
}

function moved(step: TimelineStep, minutes: number): TimelineStep {
  return {
    ...step,
    start: addMinutes(step.start, minutes),
    end: addMinutes(step.end, minutes),
    ...(step.dueBy === undefined ? {} : { dueBy: addMinutes(step.dueBy, minutes) }),
  };
}

/** A hold under way lasts until the first thing waiting for it, which may have moved. */
function heldUntil(hold: TimelineStep, all: readonly TimelineStep[]): TimelineStep {
  const [first] = all
    .filter(({ after }) => after.includes(hold.id))
    .sort((a, b) => toMs(a.start) - toMs(b.start));
  if (!first) return hold;
  return { ...hold, end: toMs(first.start) > toMs(hold.start) ? first.start : hold.start };
}

/**
 * Running late: moves every step from one onwards, and when it is due, by the same number of
 * minutes. `findClashes` then says whether anything no longer works, such as a hold that would
 * now last too long. The steps passed in are not changed.
 */
export function shift(
  steps: readonly TimelineStep[],
  minutes: number,
  { fromStepId, marks }: ShiftOptions = {},
): TimelineStep[] {
  const from = steps.find(({ id }) => id === fromStepId);
  if (fromStepId !== undefined && !from) throw new RangeError(`There is no step "${fromStepId}"`);
  const earliest = from ? toMs(from.start) : -Infinity;
  const isMarked = ({ id }: TimelineStep) => lookup(marks, id) !== undefined;
  const moves = (step: TimelineStep) => !isMarked(step) && toMs(step.start) >= earliest;

  const shifted = steps.map((step) => (moves(step) ? moved(step, minutes) : step));
  return shifted.map((step, index) => {
    const before = steps[index];
    const isUnderWay = before && step.kind === 'hold' && !isMarked(step) && !moves(before);
    return isUnderWay ? heldUntil(step, shifted) : step;
  });
}
