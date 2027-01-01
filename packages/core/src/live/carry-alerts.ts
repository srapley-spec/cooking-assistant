/** What a device still has to announce, once the marks it has made itself are counted. */
import { pendingAlerts, type Alert } from './alerts.ts';
import type { AlertState, CookState, CookStep, Marks } from './types.ts';

const marksOn = (steps: CookStep[]): Marks =>
  Object.fromEntries(steps.flatMap(({ id, marked }) => (marked ? [[id, marked]] : [])));

/**
 * Worked out again rather than crossed off: a mark can also move what comes after it, or let go of
 * what was waiting for a probe. An alert that has not changed keeps its id, so nothing is said twice.
 */
export function carryAlerts(state: CookState, steps: CookStep[], marks: Marks): AlertState[] {
  const heard = new Map(state.alerts.map((alert) => [alert.id, alert]));
  const isAhead = ({ at }: Alert) => Date.parse(at) > Date.parse(state.now);
  // As on the Worker: nobody is promised one that may never come, or told old news.
  const isWanted = (alert: Alert) =>
    heard.has(alert.id) || (isAhead(alert) ? !alert.unpredictable : alert.chaseText !== null);

  const timings = { ...state.rules.alerts, pace: state.rules.pace };
  const fromSteps = pendingAlerts(steps, marks, timings)
    .filter(isWanted)
    .map(({ id, text, at, stepIds }): AlertState => {
      return { id, text, due: at, stepIds, spokenBy: heard.get(id)?.spokenBy ?? null };
    });

  // The Worker also asks for temperatures to be checked. Only it knows when, so those stay as sent.
  const known = new Set(
    pendingAlerts(state.steps, marksOn(state.steps), timings).map(({ id }) => id),
  );
  const checks = state.alerts.filter(
    ({ id, stepIds }) => !known.has(id) && stepIds.some((step) => !marks[step]),
  );
  return [...fromSteps, ...checks].sort((a, b) => Date.parse(a.due) - Date.parse(b.due));
}
