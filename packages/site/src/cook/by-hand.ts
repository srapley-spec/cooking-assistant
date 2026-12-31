import { isWaitingForProbe, type CookState, type ProbeState } from '@cooking-assistant/core';

/**
 * Probes whose temperature a person has to type in, because nothing reports it. The house can be
 * sending an oven's temperature and nothing from a probe, so each probe is judged by itself.
 */
export function readByHand({ mode, degraded, probes, steps }: CookState): ProbeState[] {
  if (mode === 'away' || degraded) return probes;
  const needed = new Set(
    steps
      .filter((step) => step.status === 'under-way' && isWaitingForProbe(step))
      .flatMap(({ probes: used = [] }) => used.map(({ number }) => number)),
  );
  return probes.filter(
    ({ number, value, stale }) => needed.has(number) && (value === null || stale),
  );
}
