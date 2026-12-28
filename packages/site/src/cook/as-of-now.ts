import { carryOn, type LocalMark } from '@cooking-assistant/core';
import type { LiveCook } from '../live/cook-connection.ts';

/**
 * The last state heard, brought up to now: the Worker's clock carried on by this device's since
 * it arrived, every status worked out again, and the marks made here that are still to be sent.
 */
export function asOfNow(live: LiveCook, deviceNow: number, marks: LocalMark[]): LiveCook {
  const { cook, heardAt } = live;
  if (!cook || cook.finished) return live;
  const now = Date.parse(cook.now) + Math.max(0, deviceNow - heardAt);
  return { ...live, cook: carryOn(cook, new Date(now).toISOString(), marks) };
}
