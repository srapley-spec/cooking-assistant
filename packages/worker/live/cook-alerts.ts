/** Every alert of a running cook: those its steps give, and the prompts to check a temperature. */
import {
  alertId,
  emptiedPlaces,
  hasArrived,
  isHeldUp,
  isWaitingForProbe,
  measuredFrom,
  pendingAlerts,
  type Alert,
  type LiveStep,
  type StepProbe,
} from '@cooking-assistant/core';
import timings from '../config/alerts.json';
import live from '../config/live.json';
import wording from '../config/wording.json';
import { alertRule, isNotBegun } from './pace.ts';
import type { ReadingStore } from './readings.ts';
import type { RunningCook } from './running.ts';
import { isAfter, later, MINUTE, SECOND, spell } from './time.ts';

/** What each probe of a step last said, and whether it is still wanted. */
function lookAt(step: LiveStep, readings: ReadingStore) {
  const { probes = [] } = step;
  return probes.map((probe) => {
    const curve = readings.curve(probe.number, measuredFrom(step, probe));
    const point = curve.at(-1);
    const arrived = hasArrived(curve, probe);
    const isHot = point !== undefined && point.value >= probe.target;
    // One just put in is given a chance to say something before anybody is asked to look.
    const at = point?.at ?? probe.since;
    return { probe, at, arrived, held: isHot && !arrived ? probe.hold : undefined };
  });
}
type Look = ReturnType<typeof lookAt>[number];

/** When the probes a step still waits for last said anything, or null if one never has. */
function lastHeard(waiting: Look[], allProbes = false) {
  const times = waiting.map(({ at }) => at).sort((a = '', b = '') => a.localeCompare(b));
  const heard = times.filter((at) => at !== undefined);
  // Any one probe is enough to end the step, unless it needs them all.
  if (allProbes && heard.length < times.length) return null;
  return (allProbes ? heard[0] : heard.at(-1)) ?? null;
}

/** When food that is hot enough has been so for long enough, if that is all the step waits for. */
function holdEnds(waiting: Look[], allProbes = false): string | undefined {
  const ends = waiting
    .flatMap(({ at, held }) => (at && held ? [later(at, held.minutes * MINUTE)] : []))
    .sort((a, b) => a.localeCompare(b));
  if (allProbes) return ends.length === waiting.length ? ends.at(-1) : undefined;
  return ends[0];
}

/**
 * When someone has to look for themselves: at the planned end if the probes are silent. Each
 * reading puts it off, so it never comes while readings do. One typed in after the planned end
 * and still short of the target puts it off for longer. Food that is hot but has to stay so is
 * looked at again once it has, whatever the plan says.
 */
function checkTime(step: LiveStep, looks: Look[]): string {
  if (step.restReadyAt) return step.restReadyAt;
  const waiting = looks.filter(({ arrived }) => !arrived);
  const held = holdEnds(waiting, step.allProbes);
  if (held) return held;
  // One that is hot already is not what the step waits for longest.
  const heard = lastHeard(
    waiting.filter((look) => !look.held),
    step.allProbes,
  );
  if (heard === null) return step.end;
  const wait = isAfter(step.end, heard)
    ? live.staleProbeAfterSeconds * SECOND
    : timings.recheckAfterMinutes * MINUTE;
  const next = later(heard, wait);
  return isAfter(next, step.end) ? next : step.end;
}

interface Part {
  probe: Pick<StepProbe, 'label' | 'target'>;
  held: StepProbe['hold'];
}

function wanted({ probe: { label, target }, held }: Part): string {
  const words = held ? wording.probeHeld : wording.probeWanted;
  return words
    .replace('{label}', () => label)
    .replace('{target}', String(target))
    .replace('{minimum}', String(held?.minimum))
    .replace('{time}', spell(held?.minutes ?? 0));
}

/** Every part to look at. Once the rest are ready, that is only what a person took a probe out of. */
function checkText(step: LiveStep, looks: Look[]): string {
  const parts = [
    ...(step.restReadyAt ? [] : looks),
    ...emptiedPlaces(step).map((probe) => ({ probe, held: undefined })),
  ].map(wanted);
  return [wording.checkTemperature, ...(parts.length > 0 ? parts : [`${step.text}.`])].join(' ');
}

function checkAlerts(cook: RunningCook, readings: ReadingStore): Alert[] {
  const { record, times, steps, marks } = cook;
  return steps
    .filter((step) => isWaitingForProbe(step) && !marks[step.id] && !isHeldUp(step, steps, marks))
    .filter((step) => !isNotBegun(step, record))
    .map((step) => {
      // Not when a forecast says: it is for when the readings stop.
      const looks = lookAt(step, readings);
      const at = checkTime({ ...step, end: times.unprompted[step.id] ?? step.end }, looks);
      const text = checkText(step, looks);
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
  const fromSteps = pendingAlerts(cook.steps, cook.marks, alertRule(cook.record));
  return [...fromSteps, ...checkAlerts(cook, readings)].sort(
    (a, b) => Date.parse(a.at) - Date.parse(b.at),
  );
}

/** False for one that may never come, which no screen or phone should promise. */
export function isForeseen({ unpredictable, at }: Alert, now: string): boolean {
  return !unpredictable || !isAfter(at, now);
}
