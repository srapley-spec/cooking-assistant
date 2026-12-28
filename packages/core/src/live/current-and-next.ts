import { attentionAt } from './step-status.ts';
import type { CookStep, StepStatus } from './types.ts';

/** Most pressing first. Finished and future steps are not "current". */
const PRESSING: StepStatus[] = ['overdue-unconfirmed', 'due', 'under-way'];

const byTime = (time: (step: CookStep) => string) => (a: CookStep, b: CookStep) =>
  Date.parse(time(a)) - Date.parse(time(b));

/** The one step to show now, and the one after it. Either can be null. */
export function currentAndNext(steps: CookStep[]): {
  current: CookStep | null;
  next: CookStep | null;
} {
  const current =
    PRESSING.map((status) => steps.filter((step) => step.status === status))
      .map((group) => group.sort(byTime(attentionAt))[0])
      .find((step) => step !== undefined) ?? null;
  const next =
    steps.filter((step) => step.status === 'not-started').sort(byTime((step) => step.start))[0] ??
    null;
  return { current, next };
}
