import { findClashes, type Clash } from '../timeline/clashes.ts';
import type { Kitchen } from '../types.ts';
import type { LiveStep, Marks } from './types.ts';

export type PlannedTimes = Readonly<Record<string, { start: string; end: string }>>;

const NO_MINIMUM = { planned: 0, min: 0, max: 0 };

const clashesOf = (steps: readonly LiveStep[], kitchen: Kitchen) =>
  findClashes(
    steps.map((step) => ({
      ...step,
      after: step.after ?? [],
      probes: step.probes ?? [],
      minutes: step.minutes ?? NO_MINIMUM,
    })),
    kitchen,
  );

const nameOf = ({ kind, stepIds }: Clash) => [kind, ...stepIds].join('\n');

/**
 * What no longer works because of how the cook has gone. Left out: what the plan already had,
 * what is over, what a person may well manage, and being late, which has its own figure.
 */
export function newProblems(
  steps: readonly LiveStep[],
  { marks, planned, kitchen }: { marks: Marks; planned: PlannedTimes; kitchen: Kitchen },
): Clash[] {
  const before = steps.flatMap((step) => {
    const times = planned[step.id];
    return times ? [{ ...step, ...times }] : [];
  });
  const known = new Set(clashesOf(before, kitchen).map(nameOf));
  return clashesOf(steps, kitchen)
    .filter(({ severity, kind }) => severity === 'clash' && kind !== 'late')
    .filter(({ minutes }) => minutes === undefined || minutes >= 1)
    .filter(({ stepIds }) => !stepIds.some((id) => marks[id]))
    .filter((clash) => !known.has(nameOf(clash)));
}
