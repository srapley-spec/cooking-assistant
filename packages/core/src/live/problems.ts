import { findClashes, type Clash } from '../timeline/clashes.ts';
import type { Kitchen } from '../types.ts';
import { followersOf } from '../timeline/node.ts';
import type { LiveStep, Marks } from './types.ts';

type IsSkipped = (step: LiveStep) => boolean;

/**
 * The steps that count on one step's searing of a food: those in that food that wait for it, directly or not.
 * Once one has, a step that sears the food again starts afresh, as each batch does. Before that it
 * may be searing another piece, so what follows still counts on the first.
 */
function relyingOn(
  { sear, food }: { sear: LiveStep; food: string },
  steps: readonly LiveStep[],
  isSkipped: IsSkipped,
): LiveStep[] {
  const followers = followersOf(steps);
  const isUse = ({ foods = [] }: LiveStep) => foods.includes(food);
  const isAfresh = (step: LiveStep) => !isSkipped(step) && step.sears?.includes(food);
  // Each step after the sear, once for before the food was used and once for after.
  const seen = new Set<string>();
  const follow = (from: LiveStep, wasUsed: boolean): LiveStep[] =>
    (followers.get(from.id) ?? []).flatMap((step) => {
      const key = `${step.id} ${wasUsed}`;
      if (seen.has(key) || (wasUsed && isAfresh(step))) return [];
      seen.add(key);
      return [step, ...follow(step, wasUsed || isUse(step))];
    });
  const reached = new Set(follow(sear, false));
  return steps.filter((step) => reached.has(step) && isUse(step) && !isSkipped(step));
}

/**
 * Food that relies on being seared, when the step that sears it was skipped. Unlike the others, it
 * is about a step someone has marked, and it stays until the mark is taken back.
 */
export function notSeared(steps: readonly LiveStep[], marks: Marks): Clash[] {
  const isSkipped: IsSkipped = ({ id }) => marks[id]?.mark === 'skipped';
  return steps.filter(isSkipped).flatMap((sear): Clash[] => {
    // Each food on its own: searing one again does nothing for another.
    const found = (sear.sears ?? []).flatMap((food) => relyingOn({ sear, food }, steps, isSkipped));
    const relying = steps.filter((step) => found.includes(step));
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
      // Once its food is ready a probe can go into something else.
      probes: step.reachedAt ? [] : (step.probes ?? []),
      minutes: step.minutes ?? NO_MINIMUM,
    })),
    kitchen,
  );

/** The same problem has the same name, however far out it is. */
export const problemName = ({ kind, stepIds }: Clash) => [kind, ...stepIds].join('\n');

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
  const known = new Set(clashesOf(before, kitchen).map(problemName));
  return clashesOf(steps, kitchen)
    .filter(({ severity, kind }) => severity === 'clash' && kind !== 'late')
    .filter(({ minutes }) => minutes === undefined || minutes >= 1)
    .filter(({ stepIds }) => !stepIds.some((id) => marks[id]))
    .filter((clash) => !known.has(problemName(clash)));
}
