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

export async function activeCook(env: Env): Promise<CookRow | null> {
  return env.DB.prepare("SELECT id, mode FROM cooks WHERE status = 'active'").first<CookRow>();
}

/** The cook in progress, or else the one started last. */
export async function latestCook(env: Env): Promise<CookRow | null> {
  return env.DB.prepare(
    "SELECT id, mode FROM cooks ORDER BY status = 'active' DESC, created_at DESC, rowid DESC LIMIT 1",
  ).first<CookRow>();
}

export async function cookExists(env: Env, id: string): Promise<boolean> {
  return (await env.DB.prepare('SELECT 1 FROM cooks WHERE id = ?').bind(id).first()) !== null;
}

export async function endCook(env: Env, id: string, now = Date.now()) {
  await env.DB.prepare(
    "UPDATE cooks SET status = 'finished', finished_at = COALESCE(finished_at, ?) WHERE id = ?",
  )
    .bind(now, id)
    .run();
}

export async function forgetCook(env: Env, id: string) {
  await env.DB.prepare('DELETE FROM cooks WHERE id = ?').bind(id).run();
}

/** The object that runs one cook. */
export function cookObject(env: Env, id: string) {
  return env.COOKS.get(env.COOKS.idFromName(id));
}
