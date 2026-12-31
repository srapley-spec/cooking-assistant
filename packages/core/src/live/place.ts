/** Where a step belongs in a list, and how to say it. Marking it changes neither. */
import { attentionAt } from './step-status.ts';
import type { CookStep, LiveStep, Marks, OverdueRule, StepPlace } from './types.ts';
import { statusAmong } from './waiting.ts';

/** When to begin a step or, once it has begun, when it needs someone. */
export function placeOf(step: Omit<CookStep, 'estimated'>): StepPlace {
  if (step.marked?.was) return step.marked.was;
  const begun = step.status !== 'not-started';
  return { at: begun ? attentionAt(step) : step.start, begun, from: step.start, until: step.end };
}

/** Where a step nobody has marked belongs at some time, to keep with a mark made then. */
export const placeAmong = (
  step: LiveStep,
  among: { steps: readonly LiveStep[]; marks: Marks },
  now: string,
  rule: OverdueRule,
): StepPlace => placeOf({ ...step, status: statusAmong(step, among, now, rule) });
