import {
  isBeingHeld,
  isWaitingForProbe,
  type CookState,
  type ProbeState,
} from '@cooking-assistant/core';

/** Whether anybody still has to know this probe's temperature: food cooking, or kept hot. */
function isNeeded({ number, stepId }: ProbeState, { steps, now }: CookState): boolean {
  const isCooking = steps.some(
    (step) =>
      step.status === 'under-way' &&
      isWaitingForProbe(step) &&
      step.probes?.some((probe) => probe.number === number),
  );
  const marks = Object.fromEntries(
    steps.flatMap(({ id, marked }) => (marked ? [[id, marked] as const] : [])),
  );
  return isCooking || isBeingHeld(stepId, { steps, marks }, now);
}

/** Nothing sent it, or lately, or a person typed it in and may have to put it right. */
const isUnsent = ({ value, stale, typed }: ProbeState) => value === null || stale || typed === true;

/**
 * Probes whose temperature a person has to type in, because nothing reports it. The house can be
 * sending an oven's temperature and nothing from a probe, so each probe is judged by itself.
 */
export function readByHand(cook: CookState): ProbeState[] {
  if (cook.mode === 'away' || cook.degraded) return cook.probes;
  return cook.probes.filter((probe) => isUnsent(probe) && isNeeded(probe, cook));
}
