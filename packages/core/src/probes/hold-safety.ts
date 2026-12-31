import { msToMinutes, toMs } from '../time.ts';
import type { FoodSafety } from '../types.ts';
import type { Reading } from './forecast.ts';

export type HoldRule = NonNullable<FoodSafety['hotHolding']>;

export interface HoldSafety {
  /** `never-hot` when it has not yet been at the line, so it cannot have dropped below it. */
  state: 'hot' | 'dropped' | 'never-hot';
  /** When it went below, for `dropped`. */
  since?: string;
  /** Why, ready to show, for `dropped`. */
  message?: string;
}

/**
 * Degrees a minute. Food in one piece cools by a degree or two a minute at most, and a probe
 * pulled out of a hot joint was recorded falling by 17.
 */
const FASTEST_FOOD_COOLS = 5;

/** Whether it has fallen, at any time since it was last hot, faster than food does. */
const fellLikeABareProbe = (readings: readonly Reading[]): boolean =>
  readings.some((reading, index) => {
    const before = readings[index - 1];
    if (!before) return false;
    const minutes = msToMinutes(toMs(reading.at) - toMs(before.at));
    return minutes > 0 && (before.value - reading.value) / minutes > FASTEST_FOOD_COOLS;
  });

/** Whether food being kept hot has dropped below the hot-holding line. `null` with no readings. */
export function holdSafety(readings: readonly Reading[], { minimum }: HoldRule): HoldSafety | null {
  const inTime = readings
    .filter(({ value }) => Number.isFinite(value))
    .toSorted((a, b) => toMs(a.at) - toMs(b.at));
  const last = inTime.at(-1);
  if (!last) return null;
  if (last.value >= minimum) return { state: 'hot' };
  const lastHot = inTime.findLastIndex(({ value }) => value >= minimum);
  const since = inTime[lastHot + 1];
  if (lastHot < 0 || !since) return { state: 'never-hot' };
  const message = fellLikeABareProbe(inTime.slice(lastHot))
    ? `${last.value}°C, but it fell too fast to be the food. If the probe is out, check the food by hand`
    : `${last.value}°C is below the ${minimum}°C that food kept hot must stay at`;
  return { state: 'dropped', since: since.at, message };
}
