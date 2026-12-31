import type { CookStep, ProbeCurve, ProbeState } from '@cooking-assistant/core';
import type { ProbeTileProps } from '../components/probe-tile.tsx';
import { formatTemperature } from '../format/measures.ts';
import { formatClock } from '../format/time.ts';
import { count } from '../format/words.ts';
import { coolingText } from './warnings-view.ts';

export const formatReading = (value: number): string => `${value.toFixed(1)}°`;

/** What to show it reads, which while it settles is not yet about its food. */
function shown({ value, settling }: ProbeState): string {
  const reading = value ?? settling?.value ?? null;
  return reading === null ? '–' : formatReading(reading);
}

interface Surroundings {
  steps: CookStep[];
  curves?: ProbeCurve[];
}

/** What a joint has done since it was taken out: the rise while resting is what to learn from. */
function resting({ number, value }: ProbeState, { steps, curves = [] }: Surroundings) {
  const cooked = steps.findLast(
    ({ kind, status, probes = [] }) =>
      kind === 'probe' && status === 'done' && probes.some((probe) => probe.number === number),
  );
  if (!cooked?.marked || value === null) return null;
  const out = Date.parse(cooked.marked.at);
  const readings = curves.find((curve) => curve.number === number)?.readings ?? [];
  const before = readings.findLast(({ at }) => Date.parse(at) <= out)?.value;
  const rise = before === undefined ? 0 : value - before;
  const change = rise > 0 ? ` Up ${rise.toFixed(1)}°C since.` : '';
  return `Out at ${formatClock(out)}.${change}`;
}

/** Early on a forecast can be out by a quarter of an hour, so it says that it is early. */
function outlook({ forecast, target, hold, behindMinutes }: ProbeState): string {
  const stay = hold ? ` and stay hot for ${count(hold.minutes, 'minute')}` : '';
  const aim = `${formatTemperature(target)}${stay}`;
  if (!forecast) return `Target ${formatTemperature(target)}. Check by hand.`;
  const early = forecast.confidence === 'low' ? ' Too early to be sure.' : '';
  const behind =
    behindMinutes && behindMinutes > 0 ? `, ${count(behindMinutes, 'minute')} late` : '';
  return `About ${formatClock(forecast.eta)} to reach ${aim}${behind}.${early}`;
}

/** At its target, though its food may still have to stay hot for a while. */
function arrived({ target, hold, forecast }: ProbeState, at: string): string {
  const isReady = !hold || !forecast || Date.parse(forecast.eta) <= Date.parse(at);
  if (isReady) return `Reached ${formatTemperature(target)}`;
  const minimum = formatTemperature(hold.minimum);
  return `Not ready yet. Keep it at ${minimum} or above until ${formatClock(forecast.eta)}.`;
}

function meaning(probe: ProbeState, around: Surroundings): string {
  const { value, at, target, stale, settling } = probe;
  if (value === null && settling)
    return 'Settling, so this does not count yet. Type in the temperature if it is right.';
  if (value === null || at === null) return 'No reading yet';
  const cooling = coolingText(probe);
  if (cooling !== null) return cooling;
  if (stale) return `No reading since ${formatClock(at)}`;
  const out = resting(probe, around);
  if (out !== null) return out;
  return value >= target ? arrived(probe, at) : outlook(probe);
}

export const toProbeTile = (probe: ProbeState, around: Surroundings): ProbeTileProps => ({
  number: probe.number,
  label: probe.label,
  reading: shown(probe),
  meaning: meaning(probe, around),
  stale: probe.stale || probe.value === null,
  unsafe: coolingText(probe) !== null,
});
