import type { CookMode } from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { ApiError } from '../api/api-error.ts';

export interface CookRow {
  id: string;
  mode: CookMode;
}

export interface NewCook extends CookRow {
  plan: string | null;
}

export async function addActiveCook(env: Env, { id, mode, plan }: NewCook, now = Date.now()) {
  // The database allows one active cook, so two people starting at once cannot both succeed.
  const { meta } = await env.DB.prepare(
    `INSERT INTO cooks (id, mode, plan, status, created_at) VALUES (?, ?, ?, 'active', ?)
     ON CONFLICT DO NOTHING`,
  )
    .bind(id, mode, plan, now)
    .run();
  if (meta.changes === 0) throw new ApiError('conflict', 'A cook is already in progress.');
}

export async function activeCook(env: Env): Promise<NewCook | null> {
  return env.DB.prepare(
    "SELECT id, mode, plan FROM cooks WHERE status = 'active'",
  ).first<NewCook>();
}

/** The cook in progress, or else the meal started last. One that was only prep is no meal. */
export async function latestCook(env: Env): Promise<CookRow | null> {
  return env.DB.prepare(
    `SELECT id, mode FROM cooks WHERE status <> 'prepared'
     ORDER BY status = 'active' DESC, created_at DESC, rowid DESC LIMIT 1`,
  ).first<CookRow>();
}

export interface CookStatus {
  id: string;
  plan: string | null;
  /** `prepared` is one that ended without ever being the meal. */
  status: 'active' | 'finished' | 'prepared';
}

export async function cookStatus(env: Env, id: string): Promise<CookStatus | null> {
  return env.DB.prepare('SELECT id, plan, status FROM cooks WHERE id = ?')
    .bind(id)
    .first<CookStatus>();
}

/** The cook in progress for a plan, or else the last time the meal was cooked. */
export async function cookOfPlan(env: Env, plan: string): Promise<CookStatus | null> {
  return env.DB.prepare(
    `SELECT id, plan, status FROM cooks WHERE plan = ? AND status <> 'prepared'
     ORDER BY status = 'active' DESC, created_at DESC, rowid DESC LIMIT 1`,
  )
    .bind(plan)
    .first<CookStatus>();
}

/** The same for every plan that has one, by plan. */
export async function cooksOfPlans(env: Env): Promise<Map<string, CookStatus>> {
  const { results } = await env.DB.prepare(
    `SELECT id, plan, status FROM cooks WHERE plan IS NOT NULL AND status <> 'prepared'
     ORDER BY status = 'active', created_at, rowid`,
  ).all<CookStatus & { plan: string }>();
  // The last one written for a plan is the one that counts.
  return new Map(results.map((cook) => [cook.plan, cook]));
}

export async function cookExists(env: Env, id: string): Promise<boolean> {
  return (await env.DB.prepare('SELECT 1 FROM cooks WHERE id = ?').bind(id).first()) !== null;
}

/** One that was only prep ends as `prepared`, so nobody is asked to talk it over or publish it. */
export async function endCook(
  env: Env,
  { id, prepOnly }: { id: string; prepOnly: boolean },
  now = Date.now(),
) {
  await env.DB.prepare(
    'UPDATE cooks SET status = ?, finished_at = COALESCE(finished_at, ?) WHERE id = ?',
  )
    .bind(prepOnly ? 'prepared' : 'finished', now, id)
    .run();
}

/** The same cook, now somewhere else. The house only hears about one at home. */
export async function moveCook(env: Env, id: string, mode: CookMode) {
  await env.DB.prepare('UPDATE cooks SET mode = ? WHERE id = ?').bind(mode, id).run();
}

export async function forgetCook(env: Env, id: string) {
  await env.DB.prepare('DELETE FROM cooks WHERE id = ?').bind(id).run();
}

/** The object that runs one cook. */
export function cookObject(env: Env, id: string) {
  return env.COOKS.get(env.COOKS.idFromName(id));
}
