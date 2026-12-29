/** What is in the freezer, one row for each thing, so two people at two drawers both count. */
import type { FreezerExit, FrozenThing, StoredFrozenThing } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { requireSaved } from './revision.ts';

interface Row {
  id: string;
  revision: number;
  body: string;
}

const COLUMNS = 'SELECT id, revision, body FROM freezer_things';

const read = ({ id, revision, body }: Row): StoredFrozenThing => ({
  ...(JSON.parse(body) as FrozenThing),
  id,
  revision,
});

export async function listFrozen(env: Env): Promise<StoredFrozenThing[]> {
  const { results } = await env.DB.prepare(
    `${COLUMNS} WHERE gone IS NULL ORDER BY rowid`,
  ).all<Row>();
  return results.map(read);
}

/** Null when it is not there, or has gone. */
export async function getFrozen(env: Env, id: string): Promise<StoredFrozenThing | null> {
  const row = await env.DB.prepare(`${COLUMNS} WHERE id = ? AND gone IS NULL`)
    .bind(id)
    .first<Row>();
  return row && read(row);
}

async function findFrozen(env: Env, id: string): Promise<Row> {
  const row = await env.DB.prepare(`${COLUMNS} WHERE id = ?`).bind(id).first<Row>();
  if (!row) throw new ApiError('not-found', 'That is not in the freezer list.');
  return row;
}

/** The sender gives the ids, so a drawer sent twice over a poor connection is saved once. */
export async function addFrozen(
  env: Env,
  things: readonly (FrozenThing & { id: string })[],
): Promise<void> {
  await env.DB.batch(
    things.map(({ id, ...body }) =>
      env.DB.prepare(
        `INSERT INTO freezer_things (id, revision, body, updated_at) VALUES (?, 1, ?, ?)
         ON CONFLICT DO NOTHING`,
      ).bind(id, JSON.stringify(body), Date.now()),
    ),
  );
}

export async function changeFrozen(
  env: Env,
  id: string,
  { revision, thing }: { revision: number; thing: FrozenThing },
): Promise<StoredFrozenThing> {
  await findFrozen(env, id);
  requireSaved(
    await env.DB.prepare(
      `UPDATE freezer_things SET body = ?, updated_at = ?, revision = revision + 1
       WHERE id = ? AND revision = ? AND gone IS NULL`,
    )
      .bind(JSON.stringify(thing), Date.now(), id, revision)
      .run(),
  );
  return { ...thing, id, revision: revision + 1 };
}

/** `null` puts it back, as it was. */
export async function setGone(env: Env, id: string, gone: FreezerExit | null): Promise<void> {
  await findFrozen(env, id);
  await env.DB.prepare('UPDATE freezer_things SET gone = ?, updated_at = ? WHERE id = ?')
    .bind(gone, Date.now(), id)
    .run();
}
