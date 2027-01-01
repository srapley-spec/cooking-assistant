import type { LiveStep, MarkRecord, OverdueRule, StepStatus } from './types.ts';

const MINUTE = 60_000;

/** When a step needs someone: its start for something a person does, its end for a timer. */
export function attentionAt(step: LiveStep): string {
  return step.kind === 'action' ? step.start : (step.reachedAt ?? step.end);
}

/** A probe step waits for its probes, however late: its planned end is only an estimate. */
export function isWaitingForProbe(step: LiveStep): boolean {
  return step.kind === 'probe' && step.reachedAt === undefined;
}

/**
 * Whether a step is cooked with a probe in its food, over or not: the food is watched afterwards
 * too, while it rests or is kept hot, by steps that name no probe of their own.
 */
export const usesProbe = ({ probes = [] }: Pick<LiveStep, 'probes'>): boolean => probes.length > 0;

export function stepStatus(
  step: LiveStep,
  now: string,
  mark: MarkRecord | undefined,
  rule: OverdueRule,
): StepStatus {
  if (mark) return mark.mark;
  const time = Date.parse(now);
  if (time < Date.parse(step.start)) return 'not-started';
  const attention = Date.parse(attentionAt(step));
  if (isWaitingForProbe(step) || time < attention) return 'under-way';
  // An action is given its own length before it counts as passed.
  const allowed = step.kind === 'action' ? Date.parse(step.end) : attention;
  return time < allowed + rule.overdueAfterMinutes * MINUTE ? 'due' : 'overdue-unconfirmed';
}
