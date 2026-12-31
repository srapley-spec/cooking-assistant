/** What the readings say about one step that ends when its probes reach target. */
import { forecastArrival } from '../probes/arrival.ts';
import type { Reading } from '../probes/forecast.ts';
import { MINUTE, toMs } from '../time.ts';
import { emptiedPlaces, measuredFrom } from './probe-places.ts';
import type { LiveStep } from './types.ts';

/** What a probe has read since a time, oldest first. */
export type ProbeReadings = (probe: number, since: string) => readonly Reading[];

/** The first probe to finish ends a step, or the last if it needs them all. */
function expectedEnd(step: LiveStep, etas: readonly (number | null)[]): number | null {
  const { allProbes } = step;
  if (emptiedPlaces(step).length > 0) return null;
  const known = etas.filter((eta) => eta !== null);
  if (known.length === 0 || (allProbes && known.length < etas.length)) return null;
  return allProbes ? Math.max(...known) : Math.min(...known);
}

/**
 * When a step under way will end: when its readings say, or else when it was planned to. It has not
 * ended yet, so once that time has passed it is always a minute away.
 */
export function outlook(step: LiveStep, readings: ProbeReadings, now: number): number {
  const etas = (step.probes ?? []).map((probe) => {
    const eta = forecastArrival(readings(probe.number, measuredFrom(step, probe)), probe)?.eta;
    return eta === undefined ? null : toMs(eta);
  });
  const expected = expectedEnd(step, etas) ?? toMs(step.end);
  return expected > now ? expected : now + MINUTE;
}
