/** When food on a probe is ready: at its target, and hot enough for long enough to be safe. */
import { minutesToMs, msToMinutes, offsetOf, toIso, toMs } from '../time.ts';
import { forecast, type Forecast, type Reading } from './forecast.ts';

/** Food that is safe only once it has stayed this hot for this long. */
export interface ProbeHold {
  /** Degrees C. */
  minimum: number;
  minutes: number;
}

/** What a probe is waiting for. */
export interface ProbeAim {
  target: number;
  hold?: ProbeHold;
}

const inTimeOrder = (readings: readonly Reading[]) =>
  readings
    .filter(({ value }) => Number.isFinite(value))
    .toSorted((a, b) => toMs(a.at) - toMs(b.at));

/** Since when every reading has been at the minimum or above. Nothing if the last one is not. */
function hotSince(readings: readonly Reading[], minimum: number): number | undefined {
  const inOrder = inTimeOrder(readings);
  const lastBelow = inOrder.findLastIndex(({ value }) => value < minimum);
  const first = inOrder[lastBelow + 1];
  return first && toMs(first.at);
}

/** Whether the readings show that it is ready. Only readings count, not the time since the last. */
export function hasArrived(readings: readonly Reading[], { target, hold }: ProbeAim): boolean {
  const last = inTimeOrder(readings).at(-1);
  if (!last || last.value < target) return false;
  if (!hold) return true;
  const since = hotSince(readings, hold.minimum);
  return since !== undefined && msToMinutes(toMs(last.at) - since) >= hold.minutes;
}

/** When it will be ready, or `null` when there is nothing honest to say. */
export function forecastArrival(
  readings: readonly Reading[],
  { target, hold }: ProbeAim,
): Forecast | null {
  const found = forecast(readings, target);
  if (!found || !hold) return found;
  const climb = forecast(readings, hold.minimum);
  const from = hotSince(readings, hold.minimum) ?? (climb && toMs(climb.eta));
  if (from === null) return null;
  const ready = Math.max(toMs(found.eta), from + minutesToMs(hold.minutes));
  return { ...found, eta: toIso(ready, offsetOf(found.eta)) };
}
