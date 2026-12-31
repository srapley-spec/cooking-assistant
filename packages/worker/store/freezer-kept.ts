/** What meals are keeping from the freezer. */
import type { KeptFrozen, StoredFrozenThing } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { LISTED } from './listed.ts';

/**
 * Something thrown away, or never there, is kept for nobody. It is again if that is taken back.
 * Something used is still a meal's own, because taking it out to cook is how a meal uses it.
 */
const STILL_KEPT = `SELECT plan_id AS plan, line_id AS line, thing_id AS thing, quantity, unit
  FROM plan_freezer_kept JOIN freezer_things ON freezer_things.id = thing_id
  WHERE (gone IS NULL OR gone = 'used')`;

export async function listKept(env: Env): Promise<KeptFrozen[]> {
  return (await env.DB.prepare(STILL_KEPT).all<KeptFrozen>()).results;
}

/** What one meal is keeping. */
export async function keptBy(env: Env, plan: string): Promise<KeptFrozen[]> {
  const kept = env.DB.prepare(`${STILL_KEPT} AND plan_id = ?`).bind(plan);
  return (await kept.all<KeptFrozen>()).results;
}

/** Keeps shares of something for meals, if nobody has touched it since it was read. */
export async function keepFrozen(
  env: Env,
  { id, revision }: Pick<StoredFrozenThing, 'id' | 'revision'>,
  shares: readonly Omit<KeptFrozen, 'thing'>[],
): Promise<void> {
  const isAsRead = 'id = ?1 AND revision = ?2 AND gone IS NULL';
  const answers = await env.DB.batch([
    ...shares.map(({ plan, line, quantity, unit }) =>
      env.DB.prepare(
        `INSERT INTO plan_freezer_kept (plan_id, line_id, thing_id, quantity, unit)
         SELECT plans.id, ?4, ?1, ?5, ?6 FROM plans
         WHERE plans.id = ?3 AND EXISTS (SELECT 1 FROM freezer_things WHERE ${isAsRead})
         ON CONFLICT (plan_id, line_id, thing_id)
         DO UPDATE SET quantity = quantity + excluded.quantity`,
      ).bind(id, revision, plan, line, quantity, unit),
    ),
    // Two people keeping the same thing at once cannot both have read it as it is now.
    env.DB.prepare(`UPDATE freezer_things SET revision = revision + 1 WHERE ${isAsRead}`).bind(
      id,
      revision,
    ),
  ]);
  if ((answers.at(-1)?.meta.changes ?? 0) === 0) {
    throw new ApiError('conflict', 'Someone else changed this first. Load it again.');
  }
}

/** Frees what these plans keep for a line. To go in one batch with whatever else is undone. */
export const freeKept = (env: Env, planIds: readonly string[], lineId: string) =>
  env.DB.prepare(`DELETE FROM plan_freezer_kept WHERE plan_id ${LISTED} AND line_id = ?2`).bind(
    JSON.stringify(planIds),
    lineId,
  );
