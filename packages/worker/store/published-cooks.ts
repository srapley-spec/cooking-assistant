import type { Plan } from '@cooking-assistant/core';
import type { Env } from '../env.ts';

export async function markPublished(env: Env, cook: string, commit: string): Promise<void> {
  await env.DB.prepare('INSERT OR REPLACE INTO published_cooks (cook, commit_id) VALUES (?, ?)')
    .bind(cook, commit)
    .run();
}

export async function isPublished(env: Env, cook: string): Promise<boolean> {
  const row = await env.DB.prepare('SELECT 1 FROM published_cooks WHERE cook = ?')
    .bind(cook)
    .first();
  return row !== null;
}

/** The last meals cooked at home, newest first. */
export async function finishedAtHome(env: Env, most: number): Promise<string[]> {
  const { results } = await env.DB.prepare(
    `SELECT id FROM cooks WHERE status = 'finished' AND mode = 'home' AND plan IS NOT NULL AND deleted_at IS NULL
     ORDER BY finished_at DESC, rowid DESC LIMIT ?`,
  )
    .bind(most)
    .all<{ id: string }>();
  return results.map(({ id }) => id);
}

export interface FinishedCook {
  id: string;
  finishedAt: string;
  plan: Plan;
}

/** Newest first. A cook whose plan is gone, or that never had one, has no record to publish. */
export async function finishedAndUnpublished(env: Env): Promise<FinishedCook[]> {
  const { results } = await env.DB.prepare(
    `SELECT cooks.id, cooks.finished_at AS finishedAt, plans.body AS plan
     FROM cooks JOIN plans ON plans.id = cooks.plan
     WHERE cooks.status = 'finished' AND cooks.deleted_at IS NULL
       AND cooks.id NOT IN (SELECT cook FROM published_cooks)
     ORDER BY cooks.finished_at DESC, cooks.rowid DESC`,
  ).all<{ id: string; finishedAt: number; plan: string }>();
  return results.map(({ id, finishedAt, plan }) => ({
    id,
    finishedAt: new Date(finishedAt).toISOString(),
    plan: JSON.parse(plan) as Plan,
  }));
}

export interface KeptCook {
  id: string;
  finishedAt: string;
  /** Null if the plan has been deleted since. */
  plan: Plan | null;
}

/** Every meal that was cooked from a plan and kept, newest first, published or not. */
export async function keptCooks(env: Env): Promise<KeptCook[]> {
  const { results } = await env.DB.prepare(
    `SELECT cooks.id, cooks.finished_at AS finishedAt, plans.body AS plan
     FROM cooks LEFT JOIN plans ON plans.id = cooks.plan
     WHERE cooks.status = 'finished' AND cooks.deleted_at IS NULL AND cooks.plan IS NOT NULL
     ORDER BY cooks.finished_at DESC, cooks.rowid DESC`,
  ).all<{ id: string; finishedAt: number; plan: string | null }>();
  return results.map(({ id, finishedAt, plan }) => ({
    id,
    finishedAt: new Date(finishedAt).toISOString(),
    plan: plan === null ? null : (JSON.parse(plan) as Plan),
  }));
}
