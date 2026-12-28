/** Keeps a loaded cook going on a device that cannot hear from the Worker. */
import { omit } from '../lookup.ts';
import { stepStatus } from './step-status.ts';
import type { CookState, CookStep, MarkRecord } from './types.ts';

/** A mark made on this device that the Worker may not have yet. Null takes a mark back. */
export interface LocalMark {
  stepId: string;
  mark: MarkRecord | null;
}

function withLocalMark(step: CookStep, local: LocalMark | undefined): CookStep {
  if (!local) return step;
  const unmarked = omit(step, ['marked']);
  return local.mark ? { ...unmarked, marked: local.mark } : unmarked;
}

/**
 * The state as it stands at a later time, with this device's own marks applied. Without the
 * Worker's rules in the state there is nothing to work statuses out from, so only the marks show.
 */
export function carryOn(state: CookState, now: string, marks: LocalMark[] = []): CookState {
  const { rules } = state;
  const steps = state.steps.map((step): CookStep => {
    const local = marks.find(({ stepId }) => stepId === step.id);
    const own = withLocalMark(step, local);
    if (rules) return { ...own, status: stepStatus(own, now, own.marked, rules) };
    if (!local) return step;
    return { ...own, status: local.mark?.mark ?? 'due' };
  });
  return {
    ...state,
    now,
    steps,
    unconfirmed: steps.filter(({ status }) => status === 'overdue-unconfirmed').map(({ id }) => id),
  };
}
