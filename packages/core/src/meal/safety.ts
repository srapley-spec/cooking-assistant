/** What must stay true of a recipe's temperature checks when a meal changes the recipe. */
import type { Problem } from '../problem.ts';
import type { Probe, Recipe, Step } from '../types.ts';
import { isSearedBefore, waitingFor } from './order.ts';

const isGuarded = ({ safeMinimum, food }: Probe) => (safeMinimum ?? food) !== undefined;

/** Whether the step checks that something is safe to eat. */
const isCheck = ({ probes = [] }: Step) => probes.some(isGuarded);

const sameWhen = (one: Step, other: Step) =>
  JSON.stringify(one.when ?? {}) === JSON.stringify(other.when ?? {});

function keepsProbe(was: Probe, now: Probe): boolean {
  const floor = was.safeMinimum ?? -Infinity;
  const isLower = (now.safeMinimum ?? -Infinity) < floor || (now.target ?? Infinity) < floor;
  return now.food === was.food && !isLower;
}

function keepsProbes(was: Step, now: Step): boolean {
  const before = was.probes ?? [];
  const after = now.probes ?? [];
  const isKept = (probe: Probe) =>
    after.some((other) => other.place === probe.place && keepsProbe(probe, other));
  // The first probe to reach its target ends the step, so one more could end it too soon.
  const isNew = ({ place }: Probe) => !before.some((probe) => probe.place === place);
  const canEndSooner = now.kind === 'probe' && now.allProbes !== true && after.some(isNew);
  return before.filter(isGuarded).every(isKept) && !canEndSooner;
}

/** The steps done once for each batch while this one is done only once. */
function repeatedWithout({ steps }: Recipe, id: string): string[] {
  const first = steps.find(({ repeat }) => repeat);
  if (!first) return [];
  const batch = [first.id, ...(first.repeat?.with ?? [])];
  return batch.includes(id) ? [] : batch;
}

/** The step is still there, still waits for its probes, none is lower, and no batch misses it. */
function isAsSafe(was: Step, before: Recipe, after: Recipe): boolean {
  const now = after.steps.find(({ id }) => id === was.id);
  if (!now) return false;
  const written = repeatedWithout(before, was.id);
  return (
    now.kind === was.kind &&
    sameWhen(was, now) &&
    (!was.allProbes || now.allProbes === true) &&
    keepsProbes(was, now) &&
    repeatedWithout(after, was.id).every((id) => written.includes(id))
  );
}

/** A step that sears a food is still there, still does, and is still done before that food's checks. */
function keepsSearing(was: Step, before: Recipe, after: Recipe): boolean {
  const now = after.steps.find(({ id }) => id === was.id);
  if (!now || !sameWhen(was, now)) return false;
  const written = repeatedWithout(before, was.id);
  if (!repeatedWithout(after, was.id).every((id) => written.includes(id))) return false;
  return (was.sears ?? []).every((food) => {
    const checks = before.steps
      .filter(({ probes = [] }) => probes.some((probe) => probe.food === food))
      .filter((step) => isSearedBefore(before, step, food))
      .map(({ id }) => after.steps.find((step) => step.id === id));
    return (
      now.sears?.includes(food) === true &&
      checks.every((step) => step !== undefined && isSearedBefore(after, step, food))
    );
  });
}

/** What a change did to make a recipe less safe than it was written. */
export const losesSafety = (before: Recipe, after: Recipe): Problem[] => [
  ...before.steps
    .filter(isCheck)
    .filter((was) => !isAsSafe(was, before, after))
    .map(({ id }) => ({
      path: `steps/${id}`,
      message: 'a change cannot remove, lower or go round a safe minimum',
    })),
  ...before.steps
    .filter(({ sears = [] }) => sears.length > 0)
    .filter((was) => !keepsSearing(was, before, after))
    .map(({ id }) => ({
      path: `steps/${id}`,
      message: 'a change cannot remove or go round a step that sears food to make it safe',
    })),
];

/** Steps that waited for a check as written, and no longer do. */
export function goAheadOfChecks(before: Recipe, after: Recipe): { step: Step; check: Step }[] {
  return after.steps.filter(isCheck).flatMap((check) => {
    const was = waitingFor(before.steps, check.id);
    const now = waitingFor(after.steps, check.id);
    return after.steps
      .filter(({ id }) => was.has(id) && !now.has(id))
      .map((step) => ({ step, check }));
  });
}
