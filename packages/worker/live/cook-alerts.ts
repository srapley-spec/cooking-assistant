/** Every alert of a running cook: those its steps give, and the prompts to check a temperature. */
import {
  alertId,
  isHeldUp,
  isWaitingForProbe,
  pendingAlerts,
  type Alert,
  type LiveStep,
} from '@cooking-assistant/core';
import timings from '../config/alerts.json';
import live from '../config/live.json';
import wording from '../config/wording.json';
import type { ReadingStore } from './readings.ts';
import type { RunningCook } from './running.ts';
import { isAfter, later, MINUTE, SECOND } from './time.ts';

/** When the probes a step still waits for last said anything, or null if one never has. */
function lastHeard({ probes = [], allProbes, start }: LiveStep, readings: ReadingStore) {
  const latest = probes.map(({ number, target }) => {
    const point = readings.curve(number, start).at(-1);
    return { at: point?.at, reached: point !== undefined && point.value >= target };
  });
  const times = latest
    .filter(({ reached }) => !reached)
    .map(({ at }) => at)
    .sort((a = '', b = '') => a.localeCompare(b));
  const heard = times.filter((at) => at !== undefined);
  // Any one probe is enough to end the step, unless it needs them all.
  if (allProbes && heard.length < times.length) return null;
  return (allProbes ? heard[0] : heard.at(-1)) ?? null;
}

/**
 * When someone has to look for themselves: at the planned end if the probes are silent. Each
 * reading puts it off, so it never comes while readings do. One typed in after the planned end
 * and still short of the target puts it off for longer.
 */
function checkTime(step: LiveStep, readings: ReadingStore): string {
  const heard = lastHeard(step, readings);
  if (heard === null) return step.end;
  const wait = isAfter(step.end, heard)
    ? live.staleProbeAfterSeconds * SECOND
    : timings.recheckAfterMinutes * MINUTE;
  const next = later(heard, wait);
  return isAfter(next, step.end) ? next : step.end;
}

function checkText({ text, probes = [] }: LiveStep): string {
  const wanted = probes.map(({ label, target }) =>
    wording.probeWanted.replace('{label}', () => label).replace('{target}', String(target)),
  );
  return [wording.checkTemperature, ...(wanted.length > 0 ? wanted : [`${text}.`])].join(' ');
}

function checkAlerts(cook: RunningCook, readings: ReadingStore): Alert[] {
  const { record, times, steps, marks } = cook;
  return steps
    .filter((step) => isWaitingForProbe(step) && !marks[step.id] && !isHeldUp(step, steps, marks))
    .map((step) => {
      // Not when a forecast says: it is for when the readings stop.
      const at = checkTime({ ...step, end: times.unprompted[step.id] ?? step.end }, readings);
      const text = checkText(step);
      return {
        ...{ id: alertId([`${step.id} check`], at), at, text, chaseText: text },
        stepIds: [step.id],
        // At home every reading moves it, so the Worker says when. Away, the phone can know.
        unpredictable: record.mode === 'home',
      };
    });
}

export function cookAlerts(cook: RunningCook, readings: ReadingStore): Alert[] {
  if (cook.record.finishedAt) return [];
  return [...pendingAlerts(cook.steps, cook.marks, timings), ...checkAlerts(cook, readings)].sort(
    (a, b) => Date.parse(a.at) - Date.parse(b.at),
  );
}

/** False for one that may never come, which no screen or phone should promise. */
export function isForeseen({ unpredictable, at }: Alert, now: string): boolean {
  return !unpredictable || !isAfter(at, now);
}
