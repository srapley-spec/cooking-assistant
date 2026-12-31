/** Which probe is in what, and whether it has got there. */
import {
  emptiedPlaces,
  forecastArrival,
  hasArrived,
  holdSafety,
  isBeingHeld,
  measuredFrom,
  neededBy,
  scheduleDrift,
  takenAt,
  type LiveStep,
  type Marks,
  type ProbeCurve,
  type ProbeState,
  type StepProbe,
} from '@cooking-assistant/core';
import live from '../config/live.json';
import type { MeasuredPoint, Point, ReadingStore } from './readings.ts';
import type { LiveRecord } from './record.ts';
import type { RunningCook } from './running.ts';
import { isAfter, later, secondsBetween } from './time.ts';

export type Curves = (probe: number, since: string) => MeasuredPoint[];

/** Marks every probe step that has just reached its target. Its end stops being an estimate. */
export function noticeTargets(
  steps: LiveStep[],
  marks: Marks,
  curves: Curves,
  now: string,
): LiveStep[] {
  return steps.map((step) => {
    const { probes = [] } = step;
    const waiting =
      !step.reachedAt && !step.restReadyAt && !marks[step.id] && !isAfter(step.start, now);
    if (!waiting || probes.length === 0) return step;
    const reached = (probe: StepProbe) =>
      hasArrived(curves(probe.number, measuredFrom(step, probe)), probe);
    const done = step.allProbes ? probes.every(reached) : probes.some(reached);
    if (!done) return step;
    // A part somebody emptied is for a person to check, whatever the others say.
    return emptiedPlaces(step).length > 0
      ? { ...step, restReadyAt: now }
      : { ...step, reachedAt: now };
  });
}

/** Null is "check by hand": no climb to go by, or a probe that ought to be sending has stopped. */
function forecastFor(
  { step, probe }: Use,
  { marks }: RunningCook,
  { readings, stale, now }: { readings: MeasuredPoint[]; stale: boolean; now: string },
): ProbeState['forecast'] {
  if (step.kind !== 'probe' || step.reachedAt || marks[step.id]) return null;
  const found = forecastArrival(readings, probe);
  // A temperature is typed in only now and then, so an old one is still worth using.
  const isTyped = readings.at(-1)?.typed === true;
  const isUsable = !stale || (isTyped && found !== null && isAfter(found.eta, now));
  return found && isUsable ? { ...found, eta: later(found.eta, 0) } : null;
}

/** How far the forecast is from when the plan needs the step to end. */
function drift(step: LiveStep, { steps }: LiveRecord, found: ProbeState['forecast']) {
  const planned = steps.find(({ id }) => id === step.id);
  if (!found || !planned) return null;
  return Math.round(scheduleDrift(found, { end: neededBy(planned, steps) }));
}

const lastSaid = (latest: MeasuredPoint | undefined): Pick<ProbeState, 'value' | 'at' | 'typed'> =>
  latest ?? { value: null, at: null };

type Said = Pick<ReadingStore, 'curve' | 'settling'>;

/** What a probe says while it settles in what it has just been put in. */
function settlingIn(
  { step, probe, taken }: Use,
  store: Said,
  now: string,
): Pick<ProbeState, 'settling'> {
  if (!probe.settling || isAfter(step.start, now)) return {};
  return { settling: { value: store.settling(probe.number, taken).at(-1)?.value ?? null } };
}

function probeState(use: Use, cook: RunningCook, store: Said, now: string): ProbeState {
  const { step, probe } = use;
  const { hotHolding } = cook.record;
  const readings = store.curve(probe.number, use.from);
  const latest = readings.at(-1);
  const stale =
    latest !== undefined && secondsBetween(latest.at, now) > live.staleProbeAfterSeconds;
  const found = forecastFor(use, cook, { readings, stale, now });
  const isWatched = hotHolding !== null && isBeingHeld(step.id, cook, now);
  return {
    number: probe.number,
    label: probe.label,
    target: probe.target,
    ...(probe.hold && { hold: probe.hold }),
    stepId: step.id,
    ...lastSaid(latest),
    forecast: found,
    behindMinutes: drift(step, cook.record, found),
    holdSafety: isWatched ? holdSafety(readings, hotHolding) : null,
    stale,
    ...settlingIn(use, store, now),
  };
}

interface Use {
  step: LiveStep;
  probe: StepProbe;
  /** When this step took the probe, and when what it reads began to count. */
  taken: string;
  from: string;
}

/** Every step each probe is used in, in time order. A skipped step never used its probe. */
function usesByProbe(steps: LiveStep[], marks: Marks): Map<number, Use[]> {
  const uses = steps
    .filter(({ id }) => marks[id]?.mark !== 'skipped')
    .flatMap((step) =>
      (step.probes ?? []).map((probe) => ({
        ...{ step, probe },
        taken: takenAt(step, probe),
        from: measuredFrom(step, probe),
      })),
    )
    .sort((a, b) => Date.parse(a.taken) - Date.parse(b.taken));
  return Map.groupBy(uses, ({ probe }) => probe.number);
}

/**
 * Each probe once. It belongs to the last step that has started, even when that step is done, so
 * a resting joint keeps its reading until another step takes the probe.
 */
export function probeStates(cook: RunningCook, store: Said, now: string): ProbeState[] {
  return [...usesByProbe(cook.steps, cook.marks).values()]
    .map((uses) => uses.findLast(({ step }) => !isAfter(step.start, now)) ?? uses[0])
    .filter((use) => use !== undefined)
    .map((use) => probeState(use, cook, store, now))
    .sort((a, b) => a.number - b.number);
}

/** What each probe measured in each step, up to when the next step took it. */
export function probeCurves(
  { steps, marks }: Pick<RunningCook, 'steps' | 'marks'>,
  store: { thinned: (probe: number, since: string, until: string) => Point[] },
  now: string,
): ProbeCurve[] {
  return [...usesByProbe(steps, marks).values()].flatMap((uses) =>
    uses.flatMap(({ probe, from }, index) => {
      if (isAfter(from, now)) return [];
      const { number, label, target } = probe;
      const taken = uses[index + 1]?.taken ?? now;
      const until = isAfter(taken, now) ? now : taken;
      return { number, label, target, readings: store.thinned(number, from, until) };
    }),
  );
}

/** The record with every target reached so far. Only that is kept, never a step's worked-out times. */
export function withTargets(
  { record, steps }: RunningCook,
  readings: { curve: Curves },
  now: string,
): LiveRecord {
  const noticed = noticeTargets(steps, record.marks, (...args) => readings.curve(...args), now);
  return {
    ...record,
    steps: record.steps.map((step, index) => {
      const { reachedAt, restReadyAt } = noticed[index] ?? {};
      return {
        ...step,
        ...(reachedAt && { reachedAt }),
        ...(restReadyAt && { restReadyAt }),
      };
    }),
  };
}

export const targetsReached = ({ steps }: LiveRecord): number =>
  steps.filter(({ reachedAt, restReadyAt }) => reachedAt ?? restReadyAt).length;
