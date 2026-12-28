/** Gives times to what is done beforehand, once someone starts it. */
import { omit } from '../lookup.ts';
import { minutesToMs, offsetOf, toIso, toMs } from '../time.ts';
import type { Kitchen } from '../types.ts';
import { Bookings, type Booked, type Slot } from './bookings.ts';
import { estimatedSteps } from './estimated.ts';
import { assignProbes, type Probed } from './probes.ts';
import type { PrepStep, PrepTime, TimelineStep } from './types.ts';

/** Prep that is started together: steps that wait for one another, on the same day. */
export interface PrepBlock {
  /** The id of its first step. */
  id: string;
  when: PrepTime;
  /** In the order to do them. */
  steps: PrepStep[];
}

const waitsFor = (one: PrepStep, other: PrepStep) =>
  one.when === other.when && one.after.includes(other.id);

/** The prep list as the blocks it is started in, day before first. */
export function prepBlocks(prep: readonly PrepStep[]): PrepBlock[] {
  let groups: PrepStep[][] = [];
  for (const step of prep) {
    const isLinked = (group: PrepStep[]) => group.some((other) => waitsFor(step, other));
    const linked = groups.filter(isLinked);
    const joined = [...linked.flat(), step];
    const first = groups.findIndex(isLinked);
    const others = groups.filter((group) => !linked.includes(group));
    groups = first < 0 ? [...groups, joined] : others.toSpliced(first, 0, joined);
  }
  return groups.flatMap((steps) => {
    const [first] = steps;
    return first ? [{ id: first.id, when: first.when, steps }] : [];
  });
}

/** Something else going on, whose equipment and probes are in use. */
export type Busy = Booked & Probed;

export interface PrepStart {
  at: string;
  kitchen: Kitchen;
  /** The rest of the meal, and any other prep under way. It is not moved. */
  others?: readonly Busy[] | undefined;
}

/** The first time the step can run, from `ready`, when its equipment is free and set as it needs. */
function earliest(step: PrepStep, ready: number, bookings: Bookings, ends: readonly number[]) {
  const length = minutesToMs(step.minutes.planned);
  const slotFrom = (start: number): Slot => ({ start, end: start + length });
  const later = ends.filter((end) => end > ready).sort((a, b) => a - b);
  const start = [ready, ...later].find((from) => bookings.fits(step, slotFrom(from), new Set()));
  return slotFrom(start ?? ready);
}

/**
 * The steps of a block with times, worked forwards from when it is started. Each starts as soon as
 * what it waits for is done and its equipment is free. What it waits for in another block is taken
 * to be done, unless that is among `others`.
 */
export function startPrep({ steps }: PrepBlock, { at, kitchen, others = [] }: PrepStart) {
  const bookings = new Bookings(kitchen);
  for (const other of others) {
    bookings.place(other, { start: toMs(other.start), end: toMs(other.end) });
  }
  const ends = others.map(({ end }) => toMs(end));
  const begun = toMs(at);
  const estimated = estimatedSteps(steps);
  const offset = offsetOf(at);

  const timed = steps.map((step): TimelineStep => {
    const ready = Math.max(begun, ...step.after.flatMap((id) => bookings.slot(id)?.end ?? []));
    const slot = earliest(step, ready, bookings, ends);
    bookings.place(step, slot);
    ends.push(slot.end);
    return {
      ...omit(step, ['when']),
      start: toIso(slot.start, offset),
      end: toIso(slot.end, offset),
      estimated: estimated.has(step.id),
    };
  });
  const inTime = timed.toSorted((a, b) => toMs(a.start) - toMs(b.start));
  return assignProbes(inTime, kitchen, others);
}
