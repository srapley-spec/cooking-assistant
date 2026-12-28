/** When an alert is said, repeated and given up on (spec section 4.7). Pure. */
import type { Alert, AlertTimings } from '@cooking-assistant/core';
import live from '../config/live.json';
import { later, MINUTE, SECOND, secondsBetween } from './time.ts';

/** One occasion on which an alert may be announced. */
export interface Announcement {
  id: string;
  at: string;
  text: string;
  /** True for the repeats when nobody confirms. */
  repeat: boolean;
}

/** Each repeat has its own id, or a device would take it for one it has already shown. */
export function repeatsOf(
  { id, at, chaseText }: Alert,
  { repeatAfterMinutes }: Pick<AlertTimings, 'repeatAfterMinutes'>,
): Announcement[] {
  if (chaseText === null) return [];
  return repeatAfterMinutes.map((minutes, index) => ({
    id: `${id}-r${index + 1}`,
    at: later(at, minutes * MINUTE),
    text: chaseText,
    repeat: true,
  }));
}

/** Every time the kitchen speaker may be needed: shortly after it is due, then the repeats. */
export function speakerPlan(alert: Alert, timings: Omit<AlertTimings, 'v'>): Announcement[] {
  const { id, at, text } = alert;
  const first = { id, at: later(at, timings.speakerDelaySeconds * SECOND), text, repeat: false };
  return [first, ...repeatsOf(alert, timings)];
}

/** An announcement has a short life. One that was missed is dropped, never said late. */
export function isOpen({ at }: Pick<Announcement, 'at'>, now: string): boolean {
  const age = secondsBetween(at, now);
  return age >= 0 && age < live.announcementLifeSeconds;
}
