import type { PlannedStep } from './types.ts';

type Row = Pick<PlannedStep, 'id' | 'kind'> & Partial<Pick<PlannedStep, 'after'>>;

/**
 * The steps with a time that rests on a probe: its own end is a forecast, and so is everything
 * after it, up to and including the hold that takes up the slack. That hold starts when the probe
 * says, but ends when it was going to. A settled step has happened, so nothing rests on it.
 */
export function estimatedSteps<S extends Row>(
  sorted: readonly S[],
  isSettled: (step: S) => boolean = () => false,
): Set<string> {
  const estimated = new Set<string>();
  const endsAreEstimated = new Set<string>();
  for (const step of sorted) {
    if (isSettled(step)) continue;
    const follows = (step.after ?? []).some((id) => endsAreEstimated.has(id));
    if (step.kind !== 'probe' && !follows) continue;
    estimated.add(step.id);
    if (step.kind !== 'hold') endsAreEstimated.add(step.id);
  }
  return estimated;
}
