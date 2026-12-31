/** Whether a probe looks as if it has been pulled out of the food it was in. */
import { msToMinutes, toMs } from '../time.ts';
import type { Reading } from './forecast.ts';

/** A reading, and whether a person typed it in. */
export type HeldReading = Reading & { typed?: boolean | undefined };

/** Food in one piece cools by a degree or two a minute. A probe pulled out was seen to fall by 17. */
const OUT = {
  fallPerMinute: 5,
  /** Measured over at least this long, so that a flicker between two readings is not a fall. */
  overMinutes: 1,
  /** Degrees above its lowest since the fall: it is in something warm again. */
  risen: 2,
  /** In something again if it has moved by no more than this for this long, and is warmer than a room. */
  settled: { degrees: 1, minutes: 5, above: 35 },
} as const;

const minutesBetween = (from: Reading, to: Reading) => msToMinutes(toMs(to.at) - toMs(from.at));

/** Where the latest fast fall ends, or -1. */
function lastFall(readings: readonly Reading[]): number {
  return readings.findLastIndex((reading, index) => {
    const from = readings
      .slice(0, index)
      .findLast((one) => minutesBetween(one, reading) >= OUT.overMinutes);
    return (
      from !== undefined &&
      (from.value - reading.value) / minutesBetween(from, reading) > OUT.fallPerMinute
    );
  });
}

function hasSettled(readings: readonly Reading[], latest: Reading): boolean {
  const { degrees, minutes, above } = OUT.settled;
  if (latest.value <= above) return false;
  const start = readings.findLastIndex((one) => minutesBetween(one, latest) >= minutes);
  if (start < 0) return false;
  return readings.slice(start).every(({ value }) => Math.abs(value - latest.value) <= degrees);
}

/**
 * From readings oldest first. Never said of a temperature a person typed in, and no longer once
 * the probe has warmed up again or settled at something warmer than a room.
 */
export function mayBeOut(all: readonly HeldReading[]): boolean {
  const latest = all.at(-1);
  if (!latest || latest.typed) return false;
  const readings = all.filter(({ typed }) => !typed);
  const fall = lastFall(readings);
  if (fall < 0) return false;
  const since = readings.slice(fall);
  const lowest = Math.min(...since.map(({ value }) => value));
  return latest.value - lowest < OUT.risen && !hasSettled(since, latest);
}
