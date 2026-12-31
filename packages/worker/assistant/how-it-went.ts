/** What was recorded at a cook, small enough and plain enough for a model to reason about. */
import type { CookRecord } from '@cooking-assistant/core';
import config from '../config/assistant.json';
import type { Happened } from '../cooks/record.ts';
import { MINUTE } from '../live/time.ts';

type Step = Happened['steps'][number];
type Probe = NonNullable<CookRecord['probes']>[number];

const timesIn = ({ steps, probes }: Happened): string[] =>
  [
    ...steps.flatMap(({ planned, actual }) => [planned?.start, actual?.start, actual?.end]),
    ...probes.map(({ readings }) => readings[0]?.at),
  ].filter((at) => at !== undefined);

/** Evenly spread, with the first and the last always among them. */
function spread<T>(all: readonly T[], most: number): T[] {
  if (all.length <= most) return [...all];
  const gap = (all.length - 1) / (most - 1);
  return Array.from({ length: most }, (_, index) => all[Math.round(index * gap)] as T);
}

function stepFacts({ id, status, planned, actual }: Step, minute: (at: string) => number) {
  const { start, end } = actual ?? {};
  return {
    ...{ id, status },
    ...(planned && { plannedStart: minute(planned.start), plannedEnd: minute(planned.end) }),
    ...(start !== undefined && { startedAt: minute(start) }),
    ...(end !== undefined && { doneAt: minute(end) }),
    ...(planned && end !== undefined && { minutesLate: minute(end) - minute(planned.end) }),
  };
}

function probeFacts({ step, place, target, readings }: Probe, minute: (at: string) => number) {
  const reached = readings.find(({ value }) => target !== undefined && value >= target);
  return {
    ...{ step, place, target },
    ...(readings.length > 0 && { highest: Math.max(...readings.map(({ value }) => value)) }),
    ...(reached && { reachedTargetAt: minute(reached.at) }),
    readings: spread(readings, config.maxReadingsPerProbe).map(({ at, value }) => [
      minute(at),
      value,
    ]),
  };
}

/** Null when no time was recorded at all. */
export function howItWent(happened: Happened) {
  const [first, ...others] = timesIn(happened);
  if (first === undefined) return null;
  const zero = others.reduce((one, at) => (Date.parse(at) < Date.parse(one) ? at : one), first);
  const minute = (at: string) => Math.round((Date.parse(at) - Date.parse(zero)) / MINUTE);
  return {
    zero,
    steps: happened.steps.map((step) => stepFacts(step, minute)),
    probes: happened.probes.map((probe) => probeFacts(probe, minute)),
  };
}
