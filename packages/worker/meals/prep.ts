/** Marking what is done the day before or that morning, before there is a cook to mark it on. */
import type { Mark, Marks } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { unwrap } from '../live/outcome.ts';
import type { LiveRecord } from '../live/record.ts';
import { cookObject } from '../store/cooks.ts';
import { markOnPlan, unmarkOnPlan } from '../store/plan-marks.ts';
import { prepMarks, timelineOf } from './timeline.ts';
import { cookUnderWay } from './under-way.ts';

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
  const cook = await cookUnderWay(env, planId);
  if (cook?.steps.some(({ id }) => id === stepId)) {
    // Its timers are running, so the cook has to know. It tells the plan.
    unwrap(await cookObject(env, cook.id).mark({ stepId, mark, by, actor: 'person' }));
  } else if (mark === 'undo') await unmarkOnPlan(env, planId, stepId);
  else await markOnPlan(env, planId, { stepId, mark, by, at: new Date().toISOString() });
  return prepMarks(env, planId, timeline);
}

/**
 * Copies a mark made in a cook to the plan, so the plan shows it once that cook is over. The plan
 * may have been deleted meanwhile, and that must not stop the cook.
 */
export async function tellPlan(env: Env, { plan, prep, marks }: LiveRecord, stepId: string) {
  if (plan === null || !prep.some(({ id }) => id === stepId)) return;
  const marked = marks[stepId];
  try {
    if (marked) await markOnPlan(env, plan, { stepId, ...marked });
    else await unmarkOnPlan(env, plan, stepId);
  } catch {
    console.warn('A mark could not be copied to its plan');
  }
}
