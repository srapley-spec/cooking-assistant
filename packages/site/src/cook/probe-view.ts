import type { ProbeState } from '@cooking-assistant/core';
import type { ProbeTileProps } from '../components/probe-tile.tsx';
import { formatTemperature } from '../format/measures.ts';
import { formatClock } from '../format/time.ts';

export const formatReading = (value: number): string => `${value.toFixed(1)}°`;

function meaning({ value, at, target, forecast, stale }: ProbeState): string {
  if (value === null || at === null) return 'No reading yet';
  if (stale) return `No reading since ${formatClock(at)}`;
  if (value >= target) return `Reached ${formatTemperature(target)}`;
  return forecast
    ? `About ${formatClock(forecast.eta)} to reach ${formatTemperature(target)}`
    : `Target ${formatTemperature(target)}. Check by hand.`;
}

export const toProbeTile = (probe: ProbeState): ProbeTileProps => ({
  number: probe.number,
  label: probe.label,
  reading: probe.value === null ? '–' : formatReading(probe.value),
  meaning: meaning(probe),
  stale: probe.stale || probe.value === null,
});
