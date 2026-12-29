/** Marking what is done the day before or that morning, before there is a cook to mark it on. */
import type { Mark, Marks } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { markOnPlan, unmarkOnPlan } from '../store/plan-marks.ts';
import { prepMarks, timelineOf } from './timeline.ts';

interface PrepMark {
  stepId: string;
  mark: Mark | 'undo';
  by: string;
}

/** Refuses a timed step as not found: those are marked on the cook. */
export async function markPrep(
  env: Env,
  planId: string,
  { stepId, mark, by }: PrepMark,
): Promise<Marks> {
  const { timeline } = await timelineOf(env, planId);
  if (!timeline.prep.some(({ id }) => id === stepId)) {
    throw new ApiError('not-found', 'There is no such step to do beforehand.');
  }
  if (mark === 'undo') await unmarkOnPlan(env, planId, stepId);
  else await markOnPlan(env, planId, { stepId, mark, by, at: new Date().toISOString() });
  return prepMarks(env, planId, timeline);
}
