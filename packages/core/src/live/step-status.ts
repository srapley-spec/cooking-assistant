import type { AlertConfig, LiveStep, MarkRecord, StepStatus } from './types.ts';

const MINUTE = 60_000;

/** When a step needs someone: its start for something a person does, its end for a timer. */
export function attentionAt(step: LiveStep): string {
  return step.kind === 'action' ? step.start : (step.reachedAt ?? step.end);
}

/** A probe step waits for its probes, however late: its planned end is only an estimate. */
export function isWaitingForProbe(step: LiveStep): boolean {
  return step.kind === 'probe' && step.reachedAt === undefined;
}

export function stepStatus(
  step: LiveStep,
  now: string,
  mark: MarkRecord | undefined,
  config: Pick<AlertConfig, 'overdueAfterMinutes'>,
): StepStatus {
  if (mark) return mark.mark;
  const time = Date.parse(now);
  if (time < Date.parse(step.start)) return 'not-started';
  const attention = Date.parse(attentionAt(step));
  if (isWaitingForProbe(step) || time < attention) return 'under-way';
  // An action is given its own length before it counts as passed.
  const allowed = step.kind === 'action' ? Date.parse(step.end) : attention;
  return time < allowed + config.overdueAfterMinutes * MINUTE ? 'due' : 'overdue-unconfirmed';
}
