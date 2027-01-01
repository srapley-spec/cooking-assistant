/** Keeps a loaded cook going on a device that cannot hear from the Worker. */
import genericKitchen from '../generic-kitchen.ts';
import { omit } from '../lookup.ts';
import { msToMinutes, toMs } from '../time.ts';
import { endStepAt } from '../timeline/retime.ts';
import { carryAlerts } from './carry-alerts.ts';
import { placeAmong } from './place.ts';
import { isWaitingForProbe } from './step-status.ts';
import type { CookState, CookStep, MarkRecord, Marks, OverdueRule } from './types.ts';
import { isHeldUp, statusAmong } from './waiting.ts';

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

/**
 * Marking a step done says when it really ended, so what waits for it moves, as it does on the
 * Worker. The device has no list of the kitchen, so ovens and hobs are not checked again here.
 */
function retimed(
  steps: CookStep[],
  marks: Marks,
  own: LocalMark[],
  { pace }: OverdueRule,
): CookStep[] {
  // At the cook's own pace nothing waits for anything else, so a mark moves nothing, as there.
  if (pace === 'own') return steps;
  const others = (id: string) => omit(marks, [id]);
  return own.reduce((all, { stepId, mark }) => {
    const step = all.find(({ id }) => id === stepId);
    const isNew = mark?.mark === 'done' && step?.marked?.mark !== 'done';
    if (!isNew) return all;
    return endStepAt(all, genericKitchen, { stepId, at: mark.at, marks: others(stepId) });
  }, steps);
}

/** Only the Worker can try a sooner meal, so what it last found holds for a moment. */
const isSoonerStale = (state: CookState, now: string, own: LocalMark[]): boolean =>
  own.length > 0 || msToMinutes(toMs(now) - toMs(state.now)) > state.rules.overdueAfterMinutes;

/** Each step's place when it was marked, as it looked with the marks made before it. */
function withPlaces(steps: CookStep[], own: LocalMark[], rule: OverdueRule): LocalMark[] {
  return own.map(({ stepId, mark }, index) => {
    const step = steps.find(({ id }) => id === stepId);
    if (!mark || !step) return { stepId, mark };
    const earlier = own.slice(0, index).filter((other) => other.stepId !== stepId);
    const marks = marksWith(steps, earlier);
    const times = retimed(steps, marks, earlier, rule);
    const before = times.find(({ id }) => id === stepId) ?? step;
    const was = placeAmong(before, { steps: times, marks }, mark.at, rule);
    return { stepId, mark: { ...mark, was } };
  });
}

/** The state as it stands at a later time, with this device's own marks applied. */
export function carryOn(state: CookState, now: string, made: LocalMark[] = []): CookState {
  const own = withPlaces(state.steps, made, state.rules);
  const marks = marksWith(state.steps, own);
  const times = retimed(state.steps, marks, own, state.rules);
  const among = { steps: times, marks };
  const steps = state.steps.map((step, index): CookStep => {
    const { start, end } = times[index] ?? step;
    const moved = { ...omit(step, ['marked']), start, end };
    const mark = marks[step.id];
    const status = statusAmong(moved, among, now, state.rules);
    const waits = isWaitingForProbe(step) ? !mark : isHeldUp(step, times, marks);
    const estimated = step.estimated && waits;
    return { ...moved, status, estimated, ...(mark && { marked: mark }) };
  });
  return {
    ...(isSoonerStale(state, now, own) ? omit(state, ['soonerMinutes']) : state),
    now,
    steps,
    alerts: own.length > 0 ? carryAlerts(state, steps, marks) : state.alerts,
    unconfirmed: steps.filter(({ status }) => status === 'overdue-unconfirmed').map(({ id }) => id),
  };
}
