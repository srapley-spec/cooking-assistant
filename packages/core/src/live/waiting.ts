/** What has to wait while a probe is short of its target. */
import { awaitsStart } from './pace.ts';
import { isWaitingForProbe, stepStatus } from './step-status.ts';
import type { LiveStep, Marks, OverdueRule, StepStatus } from './types.ts';

/**
 * Whether a step waits, directly or through others, for a probe that has not got there. Its
 * planned time then means nothing. A step someone has done settles whatever it waited for. One that
 * was skipped does not: leaving out the rest does not mean that the roast is ready.
 */
export function isHeldUp(step: LiveStep, steps: readonly LiveStep[], marks: Marks): boolean {
  const byId = new Map(steps.map((other) => [other.id, other]));
  const seen = new Set<string>();
  const queue = [...(step.after ?? [])];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    const before = byId.get(id);
    if (!before || seen.has(id) || marks[id]?.mark === 'done') continue;
    if (isWaitingForProbe(before) && !marks[id]) return true;
    seen.add(id);
    queue.push(...(before.after ?? []));
  }
  return false;
}

/** The status of a step among the others. Use this rather than `stepStatus` for a whole cook. */
export function statusAmong(
  step: LiveStep,
  { steps, marks }: { steps: readonly LiveStep[]; marks: Marks },
  now: string,
  rule: OverdueRule,
): StepStatus {
  const mark = marks[step.id];
  if (mark) return mark.mark;
  // Somebody who has started a roast knows what it waited for, so nothing holds it up after that.
  if (awaitsStart(step, rule.pace)) return 'not-started';
  const isHeld = rule.pace !== 'own' && isHeldUp(step, steps, marks);
  return isHeld ? 'not-started' : stepStatus(step, now, mark, rule);
}
