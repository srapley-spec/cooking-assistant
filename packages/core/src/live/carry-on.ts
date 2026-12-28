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
 * The state as it stands at a later time, with this device's own marks applied.
 */
export function carryOn(state: CookState, now: string, marks: LocalMark[] = []): CookState {
  const steps = state.steps.map((step): CookStep => {
    const local = marks.find(({ stepId }) => stepId === step.id);
    const own = withLocalMark(step, local);
    return { ...own, status: stepStatus(own, now, own.marked, state.rules) };
  });
  return {
    ...state,
    now,
    steps,
    unconfirmed: steps.filter(({ status }) => status === 'overdue-unconfirmed').map(({ id }) => id),
  };
}
