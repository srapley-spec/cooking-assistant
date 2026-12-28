import type { Env } from '../env.ts';

/** The shopping lines someone has said they already have. */
export async function linesInHouse(env: Env, planId: string): Promise<Set<string>> {
  const { results } = await env.DB.prepare(
    'SELECT line_id AS id FROM shopping_have WHERE plan_id = ?',
  )
    .bind(planId)
    .all<{ id: string }>();
  return new Set(results.map(({ id }) => id));
}

/** One line at a time, so two people ticking the same list both count. */
export async function setInHouse(env: Env, planId: string, lineId: string, have: boolean) {
  const change = have
    ? 'INSERT INTO shopping_have (plan_id, line_id) VALUES (?, ?) ON CONFLICT DO NOTHING'
    : 'DELETE FROM shopping_have WHERE plan_id = ? AND line_id = ?';
  await env.DB.prepare(change).bind(planId, lineId).run();
}
