/** A stored cook, together with when everything in it will really happen. Never stored. */
import {
  cookTimes,
  pendingAlerts,
  type Alert,
  type CookTimes,
  type LiveStep,
  type ProbeReadings,
} from '@cooking-assistant/core';
import timings from '../config/alerts.json';
import live from '../config/live.json';
import type { ReadingStore } from './readings.ts';
import type { LiveRecord } from './record.ts';

export interface RunningCook {
  /** What is stored. Its steps are as planned: use `steps` for when they happen. */
  record: LiveRecord;
  times: CookTimes;
  steps: LiveStep[];
  marks: LiveRecord['marks'];
}

export function running(record: LiveRecord, store: ReadingStore, now: string): RunningCook {
  // Once a cook has ended, nothing in it moves any more.
  const at = record.finishedAt ?? now;
  const readings: ProbeReadings = (probe, since) => store.thinned(probe, since, at);
  const quietAfterMinutes = live.staleProbeAfterSeconds / 60;
  const times = cookTimes(record, readings, { now: at, quietAfterMinutes });
  return { record, times, steps: times.steps, marks: record.marks };
}

/** Every alert nobody has dealt with, whose time is known. */
export function alertsOf({ record, times, steps, marks }: RunningCook): Alert[] {
  return record.finishedAt ? [] : pendingAlerts(steps, marks, timings, times.held);
}
