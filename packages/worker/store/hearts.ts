import type { Heart, Target } from '@cooking-assistant/core';
import type { Env } from '../env.ts';

export async function listHearts(env: Env): Promise<Heart[]> {
  const { results } = await env.DB.prepare(
    'SELECT person, level, target FROM hearts ORDER BY level, target, person',
  ).all<{ person: string; level: Target['level']; target: string }>();
  return results.map(({ person, level, target }) => ({
    by: person,
    target: { level, id: target },
  }));
}

/** Forgets what anyone else loved, such as somebody taken off the list of people. */
export async function keepHeartsOf(env: Env, people: readonly string[]): Promise<void> {
  await env.DB.prepare('DELETE FROM hearts WHERE person NOT IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(people))
    .run();
}

export async function setHeart(env: Env, { by, target }: Heart, on: boolean): Promise<void> {
  const sql = on
    ? 'INSERT OR IGNORE INTO hearts (person, level, target) VALUES (?, ?, ?)'
    : 'DELETE FROM hearts WHERE person = ? AND level = ? AND target = ?';
  await env.DB.prepare(sql).bind(by, target.level, target.id).run();
}
