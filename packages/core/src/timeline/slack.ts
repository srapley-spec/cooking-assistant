/** Lets a hold take up the wait when something finishes before it was needed. */
import { minutesToMs } from '../time.ts';
import type { Booked, Bookings, Slot } from './bookings.ts';
import type { TimelineStep } from './types.ts';

export type Stretchy = Booked &
  Pick<TimelineStep, 'kind'> &
  Partial<Pick<TimelineStep, 'after' | 'maxMinutes'>>;

/** The steps placed so far, and how they follow one another. */
export interface Line<S extends Stretchy> {
  bookings: Bookings;
  next: (step: S) => readonly S[];
  /** Whether the meal, not another step, decides when it happens. */
  isPinned: (step: S) => boolean;
}

function slotOf<S extends Stretchy>({ id }: S, { bookings }: Line<S>): Slot {
  const slot = bookings.slot(id);
  if (!slot) throw new Error(`${id} has not been placed`);
  return slot;
}

/** The steps that start soonest after this one: the ones a gap is measured to. */
function soonest<S extends Stretchy>(step: S, line: Line<S>): { steps: S[]; gap: number } {
  const next = line.next(step);
  const start = Math.min(...next.map((other) => slotOf(other, line).start));
  return {
    steps: next.filter((other) => slotOf(other, line).start === start),
    gap: next.length === 0 ? 0 : start - slotOf(step, line).end,
  };
}

/** How much earlier a step can start before it meets something else it waits for. */
function waitRoom<S extends Stretchy>(step: S, line: Line<S>, moving: ReadonlySet<string>) {
  const ends = (step.after ?? [])
    .filter((id) => !moving.has(id))
    .flatMap((id) => line.bookings.slot(id)?.end ?? []);
  return slotOf(step, line).start - Math.max(-Infinity, ...ends);
}

/** How much earlier a step can start, up to `by`, with a hold taking up all of it. */
function slack<S extends Stretchy>(
  step: S,
  by: number,
  line: Line<S>,
  moving: ReadonlySet<string>,
): number {
  const { start, end } = slotOf(step, line);
  const most = Math.min(by, waitRoom(step, line, moving));
  if (most <= 0) return 0;
  if (step.kind === 'hold') {
    const longest = minutesToMs(step.maxMinutes ?? Infinity);
    const stretch = Math.min(most, longest - (end - start));
    return line.bookings.fits(step, { start: start - stretch, end }, moving) ? stretch : 0;
  }
  const { steps, gap } = soonest(step, line);
  if (line.isPinned(step) || steps.length === 0 || gap > 0) return 0;
  const also = new Set([...moving, step.id]);
  const shift = Math.min(most, ...steps.map((next) => slack(next, most, line, also)));
  const slot = { start: start - shift, end: end - shift };
  return line.bookings.fits(step, slot, moving) ? shift : 0;
}

function bringForward<S extends Stretchy>(step: S, by: number, line: Line<S>): void {
  const { start, end } = slotOf(step, line);
  if (step.kind === 'hold') {
    line.bookings.place(step, { start: start - by, end });
    return;
  }
  const { steps } = soonest(step, line);
  line.bookings.place(step, { start: start - by, end: end - by });
  for (const next of steps) bringForward(next, by, line);
}

/**
 * When a step ends before what follows it starts, brings those steps forward as far as a hold
 * further on can stretch. With no such hold, nothing moves and the gap stays to be reported.
 */
export function closeGap<S extends Stretchy>(step: S, line: Line<S>): void {
  const { steps, gap } = soonest(step, line);
  if (gap <= 0) return;
  const moving = new Set([step.id]);
  const by = Math.min(gap, ...steps.map((next) => slack(next, gap, line, moving)));
  if (by > 0) for (const next of steps) bringForward(next, by, line);
}
