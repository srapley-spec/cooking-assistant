/** The private documents there is only one of. Each save names the revision it started from. */
import type { Revision } from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { requireSaved } from './revision.ts';

export type DocumentName = 'household' | 'kitchen';

export interface Stored<T> {
  revision: Revision;
  /** `null` until it is first saved, when the revision is 0. */
  body: T | null;
}

export async function getDocument<T>(env: Env, name: DocumentName): Promise<Stored<T>> {
  const row = await env.DB.prepare('SELECT revision, body FROM private_documents WHERE name = ?')
    .bind(name)
    .first<{ revision: number; body: string }>();
  return row
    ? { revision: row.revision, body: JSON.parse(row.body) as T }
    : { revision: 0, body: null };
}

/** The caller has checked the body. Answers with the new revision. */
export async function saveDocument(
  env: Env,
  name: DocumentName,
  { revision, body }: { revision: Revision; body: object },
): Promise<Revision> {
  const text = JSON.stringify(body);
  const save =
    revision === 0
      ? env.DB.prepare(
          `INSERT INTO private_documents (body, updated_at, name, revision) VALUES (?, ?, ?, 1)
           ON CONFLICT DO NOTHING`,
        ).bind(text, Date.now(), name)
      : env.DB.prepare(
          `UPDATE private_documents SET body = ?, updated_at = ?, revision = revision + 1
           WHERE name = ? AND revision = ?`,
        ).bind(text, Date.now(), name, revision);
  requireSaved(await save.run());
  return revision + 1;
}
