import { lookup } from '../lookup.ts';
import { addMinutes, toMs } from '../time.ts';
import type { TimelineStep } from './types.ts';

export interface ShiftOptions {
  /** The first step to move. Everything starting before it stays. Omit to move everything. */
  fromStepId?: string | undefined;
  /** What has been marked, by step id. A marked step never moves. */
  marks?: Readonly<Record<string, unknown>> | undefined;
  /** Steps already under way, which stay, when their planned times do not say so. */
  underWay?: ReadonlySet<string> | undefined;
}

/** As much of a step as moving it needs, so that a step in a live cook can be moved too. */
export type Movable = Pick<TimelineStep, 'id' | 'kind' | 'start' | 'end'> &
  Partial<Pick<TimelineStep, 'after' | 'dueBy'>>;

function moved<S extends Movable>(step: S, minutes: number): S {
  return {
    ...step,
    start: addMinutes(step.start, minutes),
    end: addMinutes(step.end, minutes),
    ...(step.dueBy === undefined ? {} : { dueBy: addMinutes(step.dueBy, minutes) }),
  };
}

/** A hold under way lasts until the first thing waiting for it, which may have moved. */
function heldUntil<S extends Movable>(hold: S, all: readonly S[]): S {
  const [first] = all
    .filter(({ after = [] }) => after.includes(hold.id))
    .sort((a, b) => toMs(a.start) - toMs(b.start));
  if (!first) return hold;
  return { ...hold, end: toMs(first.start) > toMs(hold.start) ? first.start : hold.start };
}

/**
 * Running late: moves every step from one onwards, and when it is due, by the same number of
 * minutes. `findClashes` then says whether anything no longer works, such as a hold that would
 * now last too long. The steps passed in are not changed.
 */
export function shift<S extends Movable>(
  steps: readonly S[],
  minutes: number,
  { fromStepId, marks, underWay }: ShiftOptions = {},
): S[] {
  const from = steps.find(({ id }) => id === fromStepId);
  if (fromStepId !== undefined && !from) throw new RangeError(`There is no step "${fromStepId}"`);
  const earliest = from ? toMs(from.start) : -Infinity;
  const isMarked = ({ id }: Movable) => lookup(marks, id) !== undefined;
  const moves = (step: Movable) =>
    !isMarked(step) && !underWay?.has(step.id) && toMs(step.start) >= earliest;

  const shifted = steps.map((step) => (moves(step) ? moved(step, minutes) : step));
  return shifted.map((step, index) => {
    const before = steps[index];
    const isUnderWay = before && step.kind === 'hold' && !isMarked(step) && !moves(before);
    return isUnderWay ? heldUntil(step, shifted) : step;
  });
}
