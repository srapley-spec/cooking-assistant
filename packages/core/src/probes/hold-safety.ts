import { toMs } from '../time.ts';
import type { FoodSafety } from '../types.ts';
import { mayBeOut, type HeldReading } from './may-be-out.ts';

export type HoldRule = NonNullable<FoodSafety['hotHolding']>;

export interface HoldSafety {
  /** `never-hot` when it has not yet been at the line, so it cannot have dropped below it. */
  state: 'hot' | 'dropped' | 'never-hot';
  /** When it went below, for `dropped`. */
  since?: string;
  /** Why, ready to show, for `dropped`. */
  message?: string;
  /** What else may explain it, and what to do, for `dropped`. */
  note?: string;
}

/** Whether food being kept hot has dropped below the hot-holding line. `null` with no readings. */
export function holdSafety(
  readings: readonly HeldReading[],
  { minimum }: HoldRule,
): HoldSafety | null {
  const inTime = readings
    .filter(({ value }) => Number.isFinite(value))
    .toSorted((a, b) => toMs(a.at) - toMs(b.at));
  const last = inTime.at(-1);
  if (!last) return null;
  if (last.value >= minimum) return { state: 'hot' };
  const lastHot = inTime.findLastIndex(({ value }) => value >= minimum);
  const since = inTime[lastHot + 1];
  if (lastHot < 0 || !since) return { state: 'never-hot' };
  const message = `${last.value}°C is below the ${minimum}°C that food kept hot must stay at`;
  const note = 'It fell very fast, so the probe may be out: check the food by hand';
  const isOut = mayBeOut(inTime.slice(lastHot));
  return { state: 'dropped', since: since.at, message, ...(isOut && { note }) };
}
