/** What has been said about shopping. The lists themselves are worked out from the plans each time. */
import type { Sent } from '@cooking-assistant/core';
import type { Env } from '../env.ts';

/** What has been said about one plan's lines, by line id. */
export interface SaidOfShopping {
  have: Set<string>;
  sent: Map<string, Sent>;
}

/** A list of ids sent as one value, because a statement takes only so many. */
const LISTED = 'IN (SELECT value FROM json_each(?1))';

/** By plan id, for each plan asked about. */
export async function saidOfShopping(
  env: Env,
  planIds: readonly string[],
): Promise<Map<string, SaidOfShopping>> {
  const ids = JSON.stringify(planIds);
  const [have, sent] = await Promise.all([
    env.DB.prepare(
      `SELECT plan_id AS plan, line_id AS line FROM plan_shopping WHERE plan_id ${LISTED}`,
    )
      .bind(ids)
      .all<{ plan: string; line: string }>(),
    env.DB.prepare(
      `SELECT plan_id AS plan, line_id AS line, quantity FROM plan_shopping_sent
       WHERE plan_id ${LISTED}`,
    )
      .bind(ids)
      .all<Sent & { plan: string; line: string }>(),
  ]);
  const said = new Map<string, SaidOfShopping>(
    planIds.map((id) => [id, { have: new Set(), sent: new Map() }]),
  );
  for (const { plan, line } of have.results) said.get(plan)?.have.add(line);
  for (const { plan, line, quantity } of sent.results) said.get(plan)?.sent.set(line, { quantity });
  return said;
}

/** One line at a time, so two people ticking the same list both count. */
export async function setInHouse(
  env: Env,
  planIds: readonly string[],
  lineId: string,
  have: boolean,
): Promise<void> {
  const change = have
    ? `INSERT INTO plan_shopping (plan_id, line_id) SELECT id, ?2 FROM plans
       WHERE id ${LISTED} ON CONFLICT DO NOTHING`
    : `DELETE FROM plan_shopping
       WHERE plan_id ${LISTED} AND line_id = ?2`;
  await env.DB.prepare(change).bind(JSON.stringify(planIds), lineId).run();
}

export interface SentLine extends Sent {
  plan: string;
  line: string;
}

/** `quantity` is all that has now been sent for that meal, not only what was added this time. */
export async function recordSent(env: Env, lines: readonly SentLine[]): Promise<void> {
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
  await env.DB.prepare(
    `DELETE FROM plan_shopping_sent
     WHERE plan_id ${LISTED} AND line_id = ?2`,
  )
    .bind(JSON.stringify(planIds), lineId)
    .run();
}
