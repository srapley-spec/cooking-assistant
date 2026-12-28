/** Which probe is in what, and whether it has got there. */
import type { LiveStep, Marks, ProbeState, StepProbe } from '@cooking-assistant/core';
import live from '../config/live.json';
import { forecast } from './pending-core.ts';
import type { Point } from './readings.ts';
import { isAfter, secondsBetween } from './time.ts';

export type Curves = (probe: number, since: string) => Point[];

/** Marks every probe step that has just reached its target. Its end stops being an estimate. */
export function noticeTargets(
  steps: LiveStep[],
  marks: Marks,
  curves: Curves,
  now: string,
): LiveStep[] {
  return steps.map((step) => {
    const { probes = [] } = step;
    const waiting = !step.reachedAt && !marks[step.id] && !isAfter(step.start, now);
    if (!waiting || probes.length === 0) return step;
    const reached = ({ number, target }: StepProbe) => {
      const latest = curves(number, step.start).at(-1);
      return latest !== undefined && latest.value >= target;
    };
    const done = step.allProbes ? probes.every(reached) : probes.some(reached);
    return done ? { ...step, reachedAt: now, end: now } : step;
  });
}

function probeState(step: LiveStep, probe: StepProbe, curves: Curves, now: string): ProbeState {
  const latest = curves(probe.number, step.start).at(-1);
  return {
    number: probe.number,
    label: probe.label,
    target: probe.target,
    value: latest?.value ?? null,
    at: latest?.at ?? null,
    forecast: forecast(),
    stale: latest !== undefined && secondsBetween(latest.at, now) > live.staleProbeAfterSeconds,
  };
}

/** Each probe once, for the first unfinished step that uses it. */
export function probeStates(
  steps: LiveStep[],
  marks: Marks,
  curves: Curves,
  now: string,
): ProbeState[] {
  const states = new Map<number, ProbeState>();
  for (const step of steps.filter(({ id }) => !marks[id])) {
    for (const probe of step.probes ?? []) {
      if (!states.has(probe.number)) {
        states.set(probe.number, probeState(step, probe, curves, now));
      }
    }
  }
  return [...states.values()].sort((a, b) => a.number - b.number);
}
