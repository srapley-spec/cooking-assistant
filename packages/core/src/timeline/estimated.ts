import type { PlannedStep } from './types.ts';

type Row = Pick<PlannedStep, 'id' | 'kind'> & Partial<Pick<PlannedStep, 'after'>>;

/**
 * The steps whose times rest on a probe: its own end is a forecast, and so is everything after it
 * until a hold takes up the slack. A settled step has happened, so nothing rests on it.
 */
export function estimatedSteps<S extends Row>(
  sorted: readonly S[],
  isSettled: (step: S) => boolean = () => false,
): Set<string> {
  const estimated = new Set<string>();
  for (const step of sorted) {
    if (isSettled(step)) continue;
    const follows = (step.after ?? []).some((id) => estimated.has(id));
    if (step.kind === 'probe' || (follows && step.kind !== 'hold')) estimated.add(step.id);
  }
  return estimated;
}
