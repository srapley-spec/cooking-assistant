/** Decides what has to be announced now, and when to look again. */
import timings from '../config/alerts.json';
import live from '../config/live.json';
import { isOpen, repeatsOf, speakerPlan, type Announcement } from './announcements.ts';
import { cookAlerts } from './cook-alerts.ts';
import type { LiveRecord } from './record.ts';
import type { RunningCook } from './running.ts';
import { isDegraded, type Stores } from './state.ts';
import { isAfter, later, SECOND } from './time.ts';

/** Alerts a device could not have scheduled for itself: unpredictable ones, and the repeats. */
function pushPlan(cook: RunningCook, { readings }: Stores): Announcement[] {
  return cookAlerts(cook, readings).flatMap((alert) => [
    ...(alert.unpredictable ? [{ ...alert, repeat: false }] : []),
    ...repeatsOf(alert, timings),
  ]);
}

export function pushesDue(cook: RunningCook, stores: Stores, now: string): Announcement[] {
  return pushPlan(cook, stores).filter(
    (item) => isOpen(item, now) && !stores.log.has(item.id, 'pushed'),
  );
}

function houseCanSpeak(record: LiveRecord, now: string): boolean {
  return record.mode === 'home' && record.speakerOn && !isDegraded(record, now);
}

/** What the kitchen speaker should say now, oldest first. A device speaking first cancels it. */
export function speakerQueue(
  cook: RunningCook,
  { readings, log }: Stores,
  now: string,
): Announcement[] {
  if (!houseCanSpeak(cook.record, now)) return [];
  return cookAlerts(cook, readings)
    .flatMap((alert) => speakerPlan(alert, timings))
    .filter((item) => isOpen(item, now) && !log.has(item.id, 'speaker-spoke'))
    .filter((item) => item.repeat || !log.has(item.id, 'device-spoke'))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** The next moment something could change by itself, or null when nothing will. */
export function nextLook(
  cook: RunningCook,
  { readings }: Stores,
  { watching, retry, now }: { watching: boolean; retry: boolean; now: string },
): string | null {
  const { record } = cook;
  if (record.finishedAt) return null;
  const moments = cookAlerts(cook, readings).flatMap((alert) => [
    ...speakerPlan(alert, timings).map(({ at }) => at),
    alert.at,
  ]);
  if (record.mode === 'home') {
    moments.push(later(record.heardAt, timings.degradedAfterSeconds * SECOND));
  }
  if (watching) moments.push(later(now, live.heartbeatSeconds * SECOND));
  if (retry) moments.push(later(now, live.retrySeconds * SECOND));
  const [next] = moments
    .filter((at) => isAfter(at, now))
    .sort((a, b) => Date.parse(a) - Date.parse(b));
  return next ?? null;
}
