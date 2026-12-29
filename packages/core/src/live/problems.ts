import { findClashes, type Clash } from '../timeline/clashes.ts';
import type { Kitchen } from '../types.ts';
import { allFollowing } from './following.ts';
import type { LiveStep, Marks } from './types.ts';

/**
 * Food that relies on being seared, when the step that sears it was skipped. Unlike the others, it
 * is about a step someone has marked, and it stays until the mark is taken back.
 */
export function notSeared(steps: readonly LiveStep[], marks: Marks): Clash[] {
  const isSkipped = ({ id }: LiveStep) => marks[id]?.mark === 'skipped';
  return steps.filter(isSkipped).flatMap((sear): Clash[] => {
    const later = allFollowing([sear.id], steps);
    const reliesOnIt = (step: LiveStep) =>
      later.has(step.id) && !isSkipped(step) && step.foods?.some((id) => sear.sears?.includes(id));
    const relying = steps.filter(reliesOnIt);
    if (relying.length === 0) return [];
    const names = relying.map(({ text }) => `“${text}”`).join(', ');
    return [
      {
        kind: 'not-seared',
        severity: 'clash',
        stepIds: [sear.id, ...relying.map(({ id }) => id)],
        message: `“${sear.text}” was skipped, and the food in ${names} is only safe to eat if it was seared. Sear the food all over now, then mark that step done.`,
      },
    ];
  });
}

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
