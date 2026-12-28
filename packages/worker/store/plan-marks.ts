import type { MarkRecord, Marks } from '@cooking-assistant/core';
import type { Env } from '../env.ts';

/** Every mark made on a plan, also for a step the plan no longer has. */
export async function marksOnPlan(env: Env, planId: string): Promise<Marks> {
  const { results } = await env.DB.prepare(
    'SELECT step_id AS id, mark, marked_at AS at, marked_by AS by FROM plan_marks WHERE plan_id = ?',
  )
    .bind(planId)
    .all<MarkRecord & { id: string }>();
  return Object.fromEntries(results.map(({ id, mark, at, by }) => [id, { mark, at, by }]));
}

/** Marking a step the same way again keeps the first time. */
export async function markOnPlan(
  env: Env,
  planId: string,
  { stepId, mark, at, by }: MarkRecord & { stepId: string },
) {
  await env.DB.prepare(
    `INSERT INTO plan_marks (plan_id, step_id, mark, marked_at, marked_by) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (plan_id, step_id) DO UPDATE
     SET mark = excluded.mark, marked_at = excluded.marked_at, marked_by = excluded.marked_by
     WHERE mark <> excluded.mark`,
  )
    .bind(planId, stepId, mark, at, by)
    .run();
}

export async function unmarkOnPlan(env: Env, planId: string, stepId: string) {
  await env.DB.prepare('DELETE FROM plan_marks WHERE plan_id = ? AND step_id = ?')
    .bind(planId, stepId)
    .run();
}
