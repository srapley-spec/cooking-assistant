/** A stored cook, together with when everything in it will really happen. Never stored. */
import {
  cookTimes,
  type CookTimes,
  type LiveStep,
  type ProbeReadings,
} from '@cooking-assistant/core';
import type { ReadingStore } from './readings.ts';
import type { LiveRecord } from './record.ts';

export interface RunningCook {
  /** What is stored. Its steps are as planned: use `steps` for when they happen. */
  record: LiveRecord;
  times: CookTimes;
  steps: LiveStep[];
  marks: LiveRecord['marks'];
}

export function running(
  record: LiveRecord,
  store: Pick<ReadingStore, 'thinned'>,
  now: string,
): RunningCook {
  // Once a cook has ended, nothing in it moves any more.
  const at = record.finishedAt ?? now;
  const readings: ProbeReadings = (probe, since) => store.thinned(probe, since, at);
  const times = cookTimes(record, readings, at);
  return { record, times, steps: times.steps, marks: record.marks };
}
