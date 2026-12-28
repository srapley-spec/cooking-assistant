import type { ProbeCurve, ProbeState } from './types.ts';

type ProbeReading = ProbeCurve['readings'][number];

const byNumber = (a: ProbeCurve, b: ProbeCurve) => a.number - b.number;

function withReading(readings: ProbeReading[], { at, value }: ProbeState): ProbeReading[] {
  if (at === null || value === null) return readings;
  const latest = readings.at(-1);
  if (latest && Date.parse(latest.at) >= Date.parse(at)) return readings;
  return [...readings, { at, value }];
}

/**
 * One curve for each probe, for what it is in now, with its latest reading added. A probe moved
 * to something else starts again, so one joint's temperatures are never drawn as another's.
 */
export function extendCurves(curves: ProbeCurve[], probes: ProbeState[]): ProbeCurve[] {
  const extended = probes.map((probe) => {
    const { number, label, target } = probe;
    const held = curves.findLast((curve) => curve.number === number && curve.label === label);
    return { number, label, target, readings: withReading(held?.readings ?? [], probe) };
  });
  const others = curves.filter(({ number }) => !probes.some((probe) => probe.number === number));
  return [...others, ...extended].sort(byNumber);
}
