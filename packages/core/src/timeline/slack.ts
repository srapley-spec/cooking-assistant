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

/** How much longer a hold can last. */
const spare = ({ maxMinutes = Infinity }: Stretchy, { start, end }: Slot) =>
  minutesToMs(maxMinutes) - (end - start);

/** Whether a step can start this much earlier, with a hold taking up all of it. */
function canMove<S extends Stretchy>(
  step: S,
  by: number,
  line: Line<S>,
  moving: ReadonlySet<string>,
): boolean {
  const slot = slotOf(step, line);
  const start = slot.start - by;
  if (by > waitRoom(step, line, moving)) return false;
  if (step.kind === 'hold') {
    return by <= spare(step, slot) && line.bookings.fits(step, { start, end: slot.end }, moving);
  }
  const { steps, gap } = soonest(step, line);
  if (line.isPinned(step) || steps.length === 0 || gap > 0) return false;
  const also = new Set([...moving, step.id]);
  return (
    line.bookings.fits(step, { start, end: slot.end - by }, moving) &&
    steps.every((next) => canMove(next, by, line, also))
  );
}

/** The steps that move together: these, and what follows them as far as the next hold. */
function movingWith<S extends Stretchy>(steps: readonly S[], line: Line<S>): S[] {
  return steps.flatMap((step) =>
    step.kind === 'hold' ? [step] : [step, ...movingWith(soonest(step, line).steps, line)],
  );
}

/** The distances worth trying: where a step would meet the end of another, or a hold reach its limit. */
function distances<S extends Stretchy>(steps: readonly S[], gap: number, line: Line<S>): number[] {
  const ends = line.bookings.ends();
  const found = movingWith(steps, line).flatMap((step) => {
    const slot = slotOf(step, line);
    const limit = step.kind === 'hold' ? [spare(step, slot)] : [];
    return [...limit, ...ends.map((end) => slot.start - end)];
  });
  return [...new Set([gap, ...found])]
    .filter((by) => by > 0 && by <= gap)
    .sort((one, other) => other - one);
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
  const by = distances(steps, gap, line).find((distance) =>
    steps.every((next) => canMove(next, distance, line, moving)),
  );
  if (by !== undefined) for (const next of steps) bringForward(next, by, line);
}
