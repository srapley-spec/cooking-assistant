import type { Env } from '../env.ts';

/** What is needed to check an answer from a passkey. */
export interface PasskeyCheck {
  id: string;
  credentialId: string;
  /** Base64url. */
  publicKey: string;
  counter: number;
  person: string;
}

export type NewPasskey = Omit<PasskeyCheck, 'id'> & {
  /** The device it was added on, so that a person can tell two apart. */
  name: string;
};

/** Null if that passkey is already here. */
export async function addPasskey(
  env: Env,
  { credentialId, publicKey, counter, person, name }: NewPasskey,
  now = Date.now(),
): Promise<string | null> {
  const id = crypto.randomUUID();
  const { meta } = await env.DB.prepare(
    `INSERT OR IGNORE INTO passkeys
       (id, credential_id, public_key, counter, person, name, created_at, last_used_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, credentialId, publicKey, counter, person, name, now, now)
    .run();
  return meta.changes > 0 ? id : null;
}

export function findPasskey(env: Env, credentialId: string): Promise<PasskeyCheck | null> {
  return env.DB.prepare(
    `SELECT id, credential_id AS credentialId, public_key AS publicKey, counter, person
     FROM passkeys WHERE credential_id = ?`,
  )
    .bind(credentialId)
    .first<PasskeyCheck>();
}

export async function passkeyUsed(env: Env, id: string, counter: number, now = Date.now()) {
  await env.DB.prepare('UPDATE passkeys SET counter = ?, last_used_at = ? WHERE id = ?')
    .bind(counter, now, id)
    .run();
}

export async function credentialsOf(env: Env, person: string): Promise<string[]> {
  const { results } = await env.DB.prepare(
    'SELECT credential_id AS credentialId FROM passkeys WHERE person = ?',
  )
    .bind(person)
    .all<{ credentialId: string }>();
  return results.map(({ credentialId }) => credentialId);
}

export async function listPasskeys(env: Env) {
  const { results } = await env.DB.prepare(
    `SELECT id, person, name, created_at AS created, last_used_at AS lastUsed
     FROM passkeys ORDER BY person, created_at`,
  ).all<{ id: string; person: string; name: string; created: number; lastUsed: number }>();
  return results.map(({ created, lastUsed, ...passkey }) => ({
    ...passkey,
    addedAt: new Date(created).toISOString(),
    lastUsedAt: new Date(lastUsed).toISOString(),
  }));
}

export async function removePasskey(env: Env, id: string): Promise<boolean> {
  const { meta } = await env.DB.prepare('DELETE FROM passkeys WHERE id = ?').bind(id).run();
  return meta.changes > 0;
}
