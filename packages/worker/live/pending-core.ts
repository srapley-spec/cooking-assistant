/**
 * Stand-ins for two core functions that are being written (docs/stories/slice-1.md item 10).
 * Delete this file and import `shift` and `forecast` from core when they land.
 */
import type { Forecast, LiveStep, Marks } from '@cooking-assistant/core';
import { isAfter, later, MINUTE } from './time.ts';

/** Moves every step that has not started and is not marked. */
export function shift(
  steps: LiveStep[],
  minutes: number,
  { marks, now }: { marks: Marks; now: string },
): LiveStep[] {
  const move = (time: string) => later(time, minutes * MINUTE);
  return steps.map((step) =>
    marks[step.id] || !isAfter(step.start, now)
      ? step
      : { ...step, start: move(step.start), end: move(step.end) },
  );
}

/** No forecast yet: every screen already has to show "check by hand" for null. */
export function forecast(): Forecast | null {
  return null;
}
