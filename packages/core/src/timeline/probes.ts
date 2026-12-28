import { toMs } from '../time.ts';
import type { Kitchen } from '../types.ts';
import type { TimelineStep } from './types.ts';

/**
 * Gives each place that needs a probe a physical one, in the order the steps start, using a probe
 * again once its step is done. When none is free the number is `null`, which is a clash.
 */
export function assignProbes(steps: readonly TimelineStep[], kitchen: Kitchen): TimelineStep[] {
  const freeFrom = new Array<number>(kitchen.probes).fill(-Infinity);
  return steps.map((step) => ({
    ...step,
    probes: step.probes.map((probe) => {
      const index = freeFrom.findIndex((from) => from <= toMs(step.start));
      if (index < 0) return { ...probe, number: null };
      freeFrom[index] = toMs(step.end);
      return { ...probe, number: index + 1 };
    }),
  }));
}
