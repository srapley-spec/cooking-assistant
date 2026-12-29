/** Food in the house that no meal needs, and what meals have taken of it. */
import { writeAmount, type Portion, type SpareFood } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { LISTED } from './listed.ts';

interface Row {
  id: string;
  item: string;
  unit: string | null;
  quantity: number | null;
}

const fromRow = ({ id, item, unit, quantity }: Row): SpareFood => ({
  id,
  item,
  ...(unit === null ? {} : { unit }),
  quantity,
  text: writeAmount({ item, unit: unit ?? undefined, quantity: quantity ?? undefined }),
});

const COLUMNS = 'line_id AS id, item, unit, quantity';
/** More of what is there already is added to it. */
const ADDED = `ON CONFLICT (line_id) DO UPDATE SET quantity = spare_food.quantity + excluded.quantity`;

export async function listSpare(env: Env): Promise<SpareFood[]> {
  const { results } = await env.DB.prepare(
    `SELECT ${COLUMNS} FROM spare_food ORDER BY item, line_id`,
  ).all<Row>();
  return results.map(fromRow);
}

export async function getSpare(env: Env, lineId: string): Promise<SpareFood | null> {
  const row = await env.DB.prepare(`SELECT ${COLUMNS} FROM spare_food WHERE line_id = ?`)
    .bind(lineId)
    .first<Row>();
  return row && fromRow(row);
}

/** For something eaten or thrown away. */
export async function clearSpare(env: Env, lineId: string): Promise<void> {
  await env.DB.prepare('DELETE FROM spare_food WHERE line_id = ?').bind(lineId).run();
}

/** Food a plan leaves behind. To go in one batch with removing the plan, before it is gone. */
export const leaveSpare = (
  env: Env,
  planId: string,
  { id, item, unit, quantity }: Omit<SpareFood, 'text'>,
): D1PreparedStatement =>
  // Only while the plan is there, so that removing it twice at once leaves its food once.
  env.DB.prepare(
    `INSERT INTO spare_food (line_id, item, unit, quantity)
     SELECT ?2, ?3, ?4, ?5 FROM plans WHERE id = ?1 ${ADDED}`,
  ).bind(planId, id, item, unit ?? null, quantity);

/** Gives meals their shares, if nobody has touched the food since it was read. */
export async function takeSpare(
  env: Env,
  food: SpareFood,
  shares: readonly (Portion & { plan: string })[],
): Promise<void> {
  const taken = shares.reduce((sum, { quantity }) => sum + (quantity ?? 0), 0);
  const left = food.quantity === null ? null : food.quantity - taken;
  const isAsRead = 'line_id = ?1 AND quantity IS ?2';
  const answers = await env.DB.batch([
    ...shares.map(({ plan, quantity }) =>
      env.DB.prepare(
        `INSERT INTO plan_shopping_held (plan_id, line_id, item, unit, quantity)
         SELECT plans.id, spare_food.line_id, item, unit, ?4 FROM plans, spare_food
         WHERE ${isAsRead} AND plans.id = ?3
         ON CONFLICT (plan_id, line_id) DO UPDATE SET quantity = quantity + excluded.quantity`,
      ).bind(food.id, food.quantity, plan, quantity),
    ),
    left === null || left <= 0
      ? env.DB.prepare(`DELETE FROM spare_food WHERE ${isAsRead}`).bind(food.id, food.quantity)
      : env.DB.prepare(`UPDATE spare_food SET quantity = ?3 WHERE ${isAsRead}`).bind(
          food.id,
          food.quantity,
          left,
        ),
  ]);
  if ((answers.at(-1)?.meta.changes ?? 0) === 0) {
    throw new ApiError('conflict', 'Someone else changed this first. Load it again.');
  }
}

/** Puts back what these plans took. To go in one batch with whatever else is undone. */
export const returnHeld = (env: Env, planIds: readonly string[], lineId: string) => {
  const held = `FROM plan_shopping_held WHERE plan_id ${LISTED} AND line_id = ?2`;
  const ids = JSON.stringify(planIds);
  return [
    env.DB.prepare(
      `INSERT INTO spare_food (line_id, item, unit, quantity)
       SELECT line_id, item, unit, quantity ${held} ${ADDED}`,
    ).bind(ids, lineId),
    env.DB.prepare(`DELETE ${held}`).bind(ids, lineId),
  ];
};
