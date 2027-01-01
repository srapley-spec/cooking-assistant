import { attentionAt } from './step-status.ts';
import type { CookPace, CookStep, StepStatus } from './types.ts';

/** Most pressing first. Finished and future steps are not "current". */
const PRESSING: StepStatus[] = ['overdue-unconfirmed', 'due', 'under-way'];

const byTime = (time: (step: CookStep) => string) => (a: CookStep, b: CookStep) =>
  Date.parse(time(a)) - Date.parse(time(b));

interface CurrentAndNext {
  current: CookStep | null;
  next: CookStep | null;
}

const isOver = ({ status }: CookStep) => status === 'done' || status === 'skipped';
const needsSomebody = ({ status }: CookStep) =>
  status === 'due' || status === 'overdue-unconfirmed';

/**
 * At the cook's own pace the list is already in the order to do it. The step in hand is a timer
 * that has run out, before anything else, then the first thing still to do whose earlier steps
 * are over. A timer that is running needs nobody, so it is passed over, and so is what waits for it.
 */
function inListOrder(steps: CookStep[]): CurrentAndNext {
  const over = new Set(steps.filter(isOver).map(({ id }) => id));
  const known = new Set(steps.map(({ id }) => id));
  const isFree = ({ after = [] }: CookStep) => after.every((id) => over.has(id) || !known.has(id));
  const toDo = steps.filter((step) => !isOver(step) && step.status !== 'under-way');
  const ready = toDo.filter((step) => needsSomebody(step) || isFree(step));
  const current = ready.find(needsSomebody) ?? ready[0] ?? null;
  return { current, next: ready.find((step) => step !== current && !needsSomebody(step)) ?? null };
}

/** The one step to show now, and the one after it. Either can be null. */
export function currentAndNext(steps: CookStep[], pace?: CookPace): CurrentAndNext {
  if (pace === 'own') return inListOrder(steps);
  const current =
    PRESSING.map((status) => steps.filter((step) => step.status === status))
      .map((group) => group.sort(byTime(attentionAt))[0])
      .find((step) => step !== undefined) ?? null;
  const next =
    steps.filter((step) => step.status === 'not-started').sort(byTime((step) => step.start))[0] ??
    null;
  return { current, next };
}
