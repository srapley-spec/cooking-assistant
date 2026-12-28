/** Which probe is in what, and whether it has got there. */
import {
  startAfterEnd,
  type LiveStep,
  type Marks,
  type ProbeCurve,
  type ProbeState,
  type StepProbe,
} from '@cooking-assistant/core';
import live from '../config/live.json';
import { forecast } from './pending-core.ts';
import type { Point } from './readings.ts';
import { isAfter, secondsBetween } from './time.ts';

export type Curves = (probe: number, since: string) => Point[];

/**
 * Marks every probe step that has just reached its target. Its end stops being an
 * estimate, and what waits for it starts no earlier.
 */
export function noticeTargets(
  steps: LiveStep[],
  marks: Marks,
  curves: Curves,
  now: string,
): LiveStep[] {
  const noticed = steps.map((step) => {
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
  return noticed
    .filter((step, index) => step !== steps[index])
    .reduce((all, { id }) => startAfterEnd(all, marks, { stepId: id, endedAt: now }), noticed);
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

interface Use {
  step: LiveStep;
  probe: StepProbe;
}

/** Every step each probe is used in, in time order. A skipped step never used its probe. */
function usesByProbe(steps: LiveStep[], marks: Marks): Map<number, Use[]> {
  const uses = steps
    .filter(({ id }) => marks[id]?.mark !== 'skipped')
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    .flatMap((step) => (step.probes ?? []).map((probe) => ({ step, probe })));
  return Map.groupBy(uses, ({ probe }) => probe.number);
}

/**
 * Each probe once. It belongs to the last step that has started, even when that step is done, so
 * a resting joint keeps its reading until another step takes the probe.
 */
export function probeStates(
  { steps, marks }: { steps: LiveStep[]; marks: Marks },
  curves: Curves,
  now: string,
): ProbeState[] {
  return [...usesByProbe(steps, marks).values()]
    .map((uses) => uses.findLast(({ step }) => !isAfter(step.start, now)) ?? uses[0])
    .filter((use) => use !== undefined)
    .map(({ step, probe }) => probeState(step, probe, curves, now))
    .sort((a, b) => a.number - b.number);
}

/** What each probe measured in each step, up to when the next step took it. */
export function probeCurves(
  { steps, marks }: { steps: LiveStep[]; marks: Marks },
  thinned: (probe: number, since: string, until: string) => Point[],
  now: string,
): ProbeCurve[] {
  return [...usesByProbe(steps, marks).values()].flatMap((uses) =>
    uses.flatMap(({ step, probe }, index) => {
      if (isAfter(step.start, now)) return [];
      const { number, label, target } = probe;
      const taken = uses[index + 1]?.step.start ?? now;
      const until = isAfter(taken, now) ? now : taken;
      return { number, label, target, readings: thinned(number, step.start, until) };
    }),
  );
}
