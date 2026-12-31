/** What has been said about shopping. The lists themselves are worked out from the plans each time. */
import type { Portion } from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { freeKept } from './freezer-kept.ts';
import { LISTED } from './listed.ts';
import { returnHeld } from './spare-food.ts';

export interface PlanLine {
  plan: string;
  line: string;
}

/** What has been said about one plan's lines, by line id. */
export interface SaidOfShopping {
  have: Set<string>;
  sent: Map<string, Portion>;
  held: Map<string, Portion>;
  notInCupboard: Set<string>;
}

/** By plan id, for each plan asked about. */
export async function saidOfShopping(
  env: Env,
  planIds: readonly string[],
): Promise<Map<string, SaidOfShopping>> {
  const read = async <Row extends PlanLine>(table: string, more = ''): Promise<Row[]> => {
    const sql = `SELECT plan_id AS plan, line_id AS line${more} FROM ${table} WHERE plan_id ${LISTED}`;
    return (await env.DB.prepare(sql).bind(JSON.stringify(planIds)).all<Row>()).results;
  };
  const [have, sent, held, notInCupboard] = await Promise.all([
    read('plan_shopping'),
    read<PlanLine & Portion>('plan_shopping_sent', ', quantity'),
    read<PlanLine & Portion>('plan_shopping_held', ', quantity'),
    read('plan_not_in_cupboard'),
  ]);
  const said = new Map<string, SaidOfShopping>(
    planIds.map((id) => [
      id,
      { have: new Set(), sent: new Map(), held: new Map(), notInCupboard: new Set() },
    ]),
  );
  for (const { plan, line } of have) said.get(plan)?.have.add(line);
  for (const { plan, line, quantity } of sent) said.get(plan)?.sent.set(line, { quantity });
  for (const { plan, line, quantity } of held) said.get(plan)?.held.set(line, { quantity });
  for (const { plan, line } of notInCupboard) said.get(plan)?.notInCupboard.add(line);
  return said;
}

/** Line by line, so two people ticking the same list both count. A plan that has gone is left out. */
async function addTo(env: Env, table: string, lines: readonly PlanLine[]): Promise<void> {
  await env.DB.batch(
    lines.map(({ plan, line }) =>
      env.DB.prepare(
        `INSERT INTO ${table} (plan_id, line_id) SELECT id, ?2 FROM plans WHERE id = ?1
         ON CONFLICT DO NOTHING`,
      ).bind(plan, line),
    ),
  );
}

export const setInHouse = (env: Env, lines: readonly PlanLine[]): Promise<void> =>
  addTo(env, 'plan_shopping', lines);

/** Somebody looked in the cupboard, and it has to be bought. */
export const setNotInCupboard = (env: Env, lines: readonly PlanLine[]): Promise<void> =>
  addTo(env, 'plan_not_in_cupboard', lines);

/**
 * It is not in the house for these meals after all. What they took of spare food, or kept in
 * the freezer, is free again.
 */
export async function undoInHouse(env: Env, planIds: readonly string[], lineId: string) {
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM plan_shopping WHERE plan_id ${LISTED} AND line_id = ?2`).bind(
      JSON.stringify(planIds),
      lineId,
    ),
    ...returnHeld(env, planIds, lineId),
    freeKept(env, planIds, lineId),
  ]);
}

/** `quantity` is all that has now been sent for that meal, not only what was added this time. */
export async function recordSent(env: Env, lines: readonly (PlanLine & Portion)[]): Promise<void> {
  await env.DB.batch(
    lines.map(({ plan, line, quantity }) =>
      env.DB.prepare(
        `INSERT INTO plan_shopping_sent (plan_id, line_id, quantity)
         SELECT id, ?2, ?3 FROM plans WHERE id = ?1
         ON CONFLICT (plan_id, line_id) DO UPDATE SET quantity = excluded.quantity`,
      ).bind(plan, line, quantity),
    ),
  );
}

/** For something taken off the list again, so that it is offered once more. */
export async function forgetSent(env: Env, planIds: readonly string[], lineId: string) {
  await env.DB.prepare(`DELETE FROM plan_shopping_sent WHERE plan_id ${LISTED} AND line_id = ?2`)
    .bind(JSON.stringify(planIds), lineId)
    .run();
}
