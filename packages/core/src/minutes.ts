import type { Minutes, Step } from './types.ts';

export interface Duration {
  planned: number;
  min: number;
  max: number;
}

/** How long an action takes when its recipe does not say. */
export const DEFAULT_ACTION_MINUTES = 5;

const exactly = (minutes: number): Duration => ({ planned: minutes, min: minutes, max: minutes });

/** A range is planned at its midpoint and shown with both ends. */
export function duration(minutes: Minutes): Duration {
  if (typeof minutes === 'number') return exactly(minutes);
  return { planned: (minutes.min + minutes.max) / 2, min: minutes.min, max: minutes.max };
}

export function stepDuration(step: Step): Duration {
  if (step.kind === 'action') return duration(step.activeMinutes ?? DEFAULT_ACTION_MINUTES);
  return duration(step.minutes ?? 0);
}
