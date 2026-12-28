/** What has to wait while a probe is short of its target, and what happens when it gets there. */
import { isWaitingForProbe, stepStatus } from './step-status.ts';
import type { LiveStep, Marks, OverdueRule, StepStatus } from './types.ts';

/**
 * Whether a step waits, directly or through others, for a probe that has not got there. Its
 * planned time then means nothing. A step someone has marked settles whatever it waited for.
 */
export function isHeldUp(step: LiveStep, steps: readonly LiveStep[], marks: Marks): boolean {
  const byId = new Map(steps.map((other) => [other.id, other]));
  const seen = new Set<string>();
  const queue = [...(step.after ?? [])];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    const before = byId.get(id);
    if (!before || seen.has(id) || marks[id]) continue;
    if (isWaitingForProbe(before)) return true;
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
  return !mark && isHeldUp(step, steps, marks) ? 'not-started' : stepStatus(step, now, mark, rule);
}

/**
 * A step ended later than planned: whatever waits for it starts no earlier than that, keeping its
 * own length, and so on down the line. Nothing is brought forward and no hold is shortened.
 */
export function startAfterEnd(
  steps: readonly LiveStep[],
  marks: Marks,
  { stepId, endedAt }: { stepId: string; endedAt: string },
): LiveStep[] {
  const result = new Map(steps.map((step) => [step.id, step]));
  const ended = [{ id: stepId, at: Date.parse(endedAt) }];
  for (let end = ended.pop(); end !== undefined; end = ended.pop()) {
    for (const step of result.values()) {
      const late = end.at - Date.parse(step.start);
      if (late <= 0 || marks[step.id] || !step.after?.includes(end.id)) continue;
      const finish = Date.parse(step.end) + late;
      const start = new Date(end.at).toISOString();
      result.set(step.id, { ...step, start, end: new Date(finish).toISOString() });
      ended.push({ id: step.id, at: finish });
    }
  }
  return [...result.values()];
}
