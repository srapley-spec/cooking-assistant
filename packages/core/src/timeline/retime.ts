import { lookup } from '../lookup.ts';
import { minutesToMs, offsetOf, toIso, toMs } from '../time.ts';
import type { Kitchen } from '../types.ts';
import { Bookings, type Slot } from './bookings.ts';
import { followersOf, inOrder } from './node.ts';
import type { Movable } from './shift.ts';
import { closeGap } from './slack.ts';
import type { TimelineStep } from './types.ts';

/** As much of a step as re-timing it needs. A hold with no `minutes` has no minimum. */
export type Retimable = Movable &
  Partial<Pick<TimelineStep, 'equipment' | 'setting' | 'maxMinutes' | 'minutes'>>;

export interface Ending {
  stepId: string;
  /** When it really ended, or when a forecast says it will. */
  at: string;
  /** What has been marked, by step id. A marked step never moves. */
  marks?: Readonly<Record<string, unknown>> | undefined;
  /**
   * When the plan said it would end, where the step given no longer says so because it has been
   * re-timed already. Only a step that ended before this leaves a gap to close.
   */
  plannedEnd?: string | undefined;
}

const slotOf = ({ start, end }: Movable): Slot => ({ start: toMs(start), end: toMs(end) });

/** Later if what it waits for ends later. A hold gives up its spare time first. */
function pushed(step: Retimable, { start, end }: Slot, ready: number): Slot {
  if (ready <= start) return { start, end };
  if (step.kind !== 'hold') return { start: ready, end: end + ready - start };
  return { start: ready, end: Math.max(end, ready + minutesToMs(step.minutes?.min ?? 0)) };
}

/**
 * Re-times a meal when a step ends at a different time from the plan. Late, the steps that wait
 * for it start later, and holds give up their spare time first. Early, they start sooner only as
 * far as a hold further on can stretch, so nothing is ready too soon. The meal is never moved to
 * hide a problem: `findClashes` on the result says what no longer works.
 */
export function endStepAt<S extends Retimable>(
  steps: readonly S[],
  kitchen: Kitchen,
  { stepId, at, marks, plannedEnd }: Ending,
): S[] {
  const ended = steps.find(({ id }) => id === stepId);
  if (!ended) throw new RangeError(`There is no step "${stepId}"`);
  const isFixed = (step: S) => step === ended || lookup(marks, step.id) !== undefined;
  const bookings = new Bookings(kitchen);
  const end = toMs(at);
  for (const step of steps) bookings.place(step, slotOf(step));
  bookings.place(ended, { start: Math.min(toMs(ended.start), end), end });

  for (const step of inOrder(steps).sorted.filter((other) => !isFixed(other))) {
    const ends = (step.after ?? []).flatMap((id) => bookings.slot(id)?.end ?? []);
    bookings.place(step, pushed(step, slotOf(step), Math.max(-Infinity, ...ends)));
  }
  // Only a step that ended early leaves a gap to close. A gap that was in the plan is there on
  // purpose, such as for somebody to be free, and a step ended on time or late must not close it.
  if (end < toMs(plannedEnd ?? ended.end)) {
    const followers = followersOf(steps);
    closeGap(ended, {
      bookings,
      next: ({ id }) => (followers.get(id) ?? []).filter((step) => !isFixed(step)),
      isPinned: ({ dueBy }) => dueBy !== undefined,
    });
  }

  return steps.map((step) => {
    const now = bookings.slot(step.id) ?? slotOf(step);
    const was = slotOf(step);
    const write = (ms: number, before: number, iso: string) =>
      ms === before ? iso : toIso(ms, offsetOf(iso));
    return {
      ...step,
      start: write(now.start, was.start, step.start),
      end: write(now.end, was.end, step.end),
    };
  });
}
