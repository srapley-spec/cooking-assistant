/** Keeps a loaded cook going on a device that cannot hear from the Worker. */
import { omit } from '../lookup.ts';
import { isWaitingForProbe } from './step-status.ts';
import type { CookState, CookStep, LiveStep, MarkRecord, Marks } from './types.ts';
import { startAfterEnd, statusAmong } from './waiting.ts';

/** A mark made on this device that the Worker may not have yet. Null takes a mark back. */
export interface LocalMark {
  stepId: string;
  mark: MarkRecord | null;
}

function marksWith(steps: CookStep[], own: LocalMark[]): Marks {
  const all = [...steps.map(({ id, marked }) => ({ stepId: id, mark: marked ?? null })), ...own];
  return Object.fromEntries(
    // A later one replaces an earlier one for the same step, and null replaces it with nothing.
    [...new Map(all.map(({ stepId, mark }) => [stepId, mark]))].flatMap(([id, mark]) =>
      mark ? [[id, mark]] : [],
    ),
  );
}

/** Marking a probe step done says when it really ended, so what waits for it moves too, as it does
 * on the Worker. */
function retimed(steps: LiveStep[], marks: Marks, own: LocalMark[]): LiveStep[] {
  return own.reduce((all, { stepId, mark }) => {
    const step = all.find(({ id }) => id === stepId);
    if (!mark || !step || !isWaitingForProbe(step)) return all;
    return startAfterEnd(all, marks, { stepId, endedAt: mark.at });
  }, steps);
}

/** The state as it stands at a later time, with this device's own marks applied. */
export function carryOn(state: CookState, now: string, own: LocalMark[] = []): CookState {
  const marks = marksWith(state.steps, own);
  const times = retimed(state.steps, marks, own);
  const among = { steps: times, marks };
  const steps = state.steps.map((step, index): CookStep => {
    const { start, end } = times[index] ?? step;
    const moved = { ...omit(step, ['marked']), start, end };
    const mark = marks[step.id];
    const status = statusAmong(moved, among, now, state.rules);
    return { ...moved, status, ...(mark && { marked: mark }) };
  });
  return {
    ...state,
    now,
    steps,
    unconfirmed: steps.filter(({ status }) => status === 'overdue-unconfirmed').map(({ id }) => id),
  };
}
