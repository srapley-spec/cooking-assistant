/** Plans as stored. Nothing here checks a plan: save one through meals/plans.ts. */
import type { Coming, Plan, SavedPlan } from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { requireSaved } from './revision.ts';

interface Row {
  revision: number;
  body: string;
  coming: string | null;
}

/** Calendar days, `2031-01-05`. */
export interface DayRange {
  from: string;
  to?: string | undefined;
}

const fromRow = ({ revision, body, coming }: Row): SavedPlan => ({
  revision,
  plan: JSON.parse(body) as Plan,
  coming: coming === null ? null : (JSON.parse(coming) as Coming),
});

export async function getPlan(env: Env, id: string): Promise<SavedPlan | null> {
  const row = await env.DB.prepare('SELECT revision, body, coming FROM plans WHERE id = ?')
    .bind(id)
    .first<Row>();
  return row && fromRow(row);
}

/** Every plan, before and after its meal, soonest first. */
export async function listPlans(env: Env): Promise<SavedPlan[]> {
  const { results } = await env.DB.prepare(
    'SELECT revision, body, coming FROM plans ORDER BY date, id',
  ).all<Row>();
  return results.map(fromRow);
}

/** The plans for meals from one day to another, both included. No last day means every one after. */
export async function plansBetween(env: Env, { from, to }: DayRange): Promise<SavedPlan[]> {
  const { results } = await env.DB.prepare(
    `SELECT revision, body, coming FROM plans
     WHERE date >= ?1 AND (?2 IS NULL OR date <= ?2) ORDER BY date, id`,
  )
    .bind(from, to ?? null)
    .all<Row>();
  return results.map(fromRow);
}

export async function insertPlan(env: Env, plan: Plan): Promise<SavedPlan> {
  await env.DB.prepare(
    'INSERT INTO plans (id, revision, date, body, updated_at) VALUES (?, 1, ?, ?, ?)',
  )
    .bind(plan.id, plan.date, JSON.stringify(plan), Date.now())
    .run();
  return { revision: 1, plan, coming: null };
}

/** Replaces a plan, if it is still at the revision given. */
export async function replacePlan(
  env: Env,
  { revision, plan, coming }: SavedPlan,
): Promise<SavedPlan> {
  requireSaved(
    await env.DB.prepare(
      `UPDATE plans SET date = ?, body = ?, coming = ?, updated_at = ?, revision = revision + 1
       WHERE id = ? AND revision = ?`,
    )
      .bind(
        plan.date,
        JSON.stringify(plan),
        coming && JSON.stringify(coming),
        Date.now(),
        plan.id,
        revision,
      )
      .run(),
  );
  return { revision: revision + 1, plan, coming };
}

/** Removes the plan and what was said about its shopping and its steps. */
export async function removePlan(env: Env, id: string): Promise<boolean> {
  const [, , , removed] = await env.DB.batch([
    env.DB.prepare('DELETE FROM plan_shopping WHERE plan_id = ?').bind(id),
    env.DB.prepare('DELETE FROM plan_shopping_sent WHERE plan_id = ?').bind(id),
    env.DB.prepare('DELETE FROM plan_marks WHERE plan_id = ?').bind(id),
    env.DB.prepare('DELETE FROM plans WHERE id = ?').bind(id),
  ]);
  return (removed?.meta.changes ?? 0) > 0;
}
