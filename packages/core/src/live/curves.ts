/** What each probe has read so far, for drawing (GET /cooks/:id/curves). */
import type { CONTRACT_VERSION } from '../api-error.ts';
import type { ProbeState } from './types.ts';

export interface ProbeReading {
  at: string;
  value: number;
}

export interface ProbeCurve {
  number: number;
  label: string;
  target: number;
  /** Oldest first. */
  readings: ProbeReading[];
}

export interface ProbeCurves {
  v: typeof CONTRACT_VERSION;
  curves: ProbeCurve[];
}

const byNumber = (a: ProbeCurve, b: ProbeCurve) => a.number - b.number;

function withReading(readings: ProbeReading[], { at, value }: ProbeState): ProbeReading[] {
  if (at === null || value === null) return readings;
  const latest = readings.at(-1);
  if (latest && Date.parse(latest.at) >= Date.parse(at)) return readings;
  return [...readings, { at, value }];
}

/**
 * Adds the latest reading of each probe to its curve. A probe moved to something else starts a
 * new curve, so one joint's temperatures are never drawn as another's.
 */
export function extendCurves(curves: ProbeCurve[], probes: ProbeState[]): ProbeCurve[] {
  const extended = probes.map((probe) => {
    const { number, label, target } = probe;
    const held = curves.find((curve) => curve.number === number && curve.label === label);
    return { number, label, target, readings: withReading(held?.readings ?? [], probe) };
  });
  const others = curves.filter(({ number }) => !probes.some((probe) => probe.number === number));
  return [...others, ...extended].sort(byNumber);
}
