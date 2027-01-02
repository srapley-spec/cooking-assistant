/** What has changed in the cupboard since the public list was made. Never written to that list. */
import type { CupboardChange, CupboardExit, CupboardItem } from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { requireSaved } from './revision.ts';

interface Row extends Omit<CupboardChange, 'item'> {
  body: string | null;
}

export async function cupboardChanges(env: Env): Promise<CupboardChange[]> {
  const { results } = await env.DB.prepare(
    'SELECT id, revision, body, gone FROM cupboard_things ORDER BY rowid',
  ).all<Row>();
  return results.map(({ body, ...row }) => ({
    ...row,
    item: body === null ? null : (JSON.parse(body) as CupboardItem),
  }));
}

/** The sender gives the id, so a thing sent twice over a poor connection is saved once. */
export async function addToCupboard(env: Env, id: string, item: CupboardItem): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO cupboard_things (id, revision, body, updated_at) VALUES (?, 1, ?, ?)
     ON CONFLICT DO NOTHING`,
  )
    .bind(id, JSON.stringify(item), Date.now())
    .run();
}

/** A thing on the public list has no row until something is first said about it. */
const startRow = (env: Env, id: string) =>
  env.DB.prepare(
    `INSERT INTO cupboard_things (id, revision, updated_at) VALUES (?, 0, ?)
     ON CONFLICT DO NOTHING`,
  ).bind(id, Date.now());

/**
 * Also puts back what had gone, because that is how something bought again is saved. Going counts
 * as a change, so nobody puts it back by saving what they had open before it went.
 */
export async function changeInCupboard(
  env: Env,
  id: string,
  { revision, item }: { revision: number; item: CupboardItem },
): Promise<void> {
  const [, saved] = await env.DB.batch([
    startRow(env, id),
    env.DB.prepare(
      `UPDATE cupboard_things
       SET body = ?, gone = NULL, updated_at = ?, revision = revision + 1
       WHERE id = ? AND revision = ?`,
    ).bind(JSON.stringify(item), Date.now(), id, revision),
  ]);
  if (saved) requireSaved(saved);
}

/** `null` puts it back, as it was. */
export async function setGone(env: Env, id: string, gone: CupboardExit | null): Promise<void> {
  await env.DB.batch([
    startRow(env, id),
    env.DB.prepare(
      `UPDATE cupboard_things SET gone = ?, updated_at = ?, revision = revision + 1 WHERE id = ?`,
    ).bind(gone, Date.now(), id),
  ]);
}
