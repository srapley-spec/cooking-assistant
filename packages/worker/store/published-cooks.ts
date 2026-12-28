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
