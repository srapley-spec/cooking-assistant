import { lookup } from '../lookup.ts';
import type { FoodSafety, Kitchen } from '../types.ts';
import { toMs } from '../time.ts';
import type { AssignedProbe, TimelineStep } from './types.ts';

/** The probe, with how long its food has to stay hot, if the food-safety table says so. */
export function withHold(probe: AssignedProbe, table: FoodSafety | undefined): AssignedProbe {
  const { minimum, holdMinutes } = lookup(table?.foods, probe.food ?? '') ?? {};
  if (minimum === undefined || holdMinutes === undefined) return probe;
  return { ...probe, hold: { minimum, minutes: holdMinutes } };
}

/** A step whose probes are already numbered. */
export interface Probed {
  start: string;
  end: string;
  probes?: readonly { number: number | null }[];
}

interface Taken {
  number: number;
  start: number;
  end: number;
}

const takenBy = ({ start, end, probes = [] }: Probed): Taken[] =>
  probes.flatMap(({ number }) =>
    number === null ? [] : [{ number, start: toMs(start), end: toMs(end) }],
  );

/**
 * Gives each place that needs a probe a physical one, in the order the steps start, using a probe
 * again once its step is done. When none is free the number is `null`, which is a clash. The
 * probes of `others` stay as they are.
 */
export function assignProbes(
  steps: readonly TimelineStep[],
  kitchen: Kitchen,
  others: readonly Probed[] = [],
): TimelineStep[] {
  const all = Array.from({ length: kitchen.probes }, (_, index) => index + 1);
  const taken = others.flatMap(takenBy);
  return steps.map((step) => {
    const [start, end] = [toMs(step.start), toMs(step.end)];
    const probes = step.probes.map((probe) => {
      const isFree = (number: number) =>
        !taken.some((use) => use.number === number && use.start < end && start < use.end);
      const number = all.find(isFree) ?? null;
      if (number !== null) taken.push({ number, start, end });
      return { ...probe, number };
    });
    return { ...step, probes };
  });
}
