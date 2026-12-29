import type { Env } from '../env.ts';
import { hash, randomToken } from '../auth/tokens.ts';

export interface Device {
  id: string;
  name: string;
  person: string;
}

const LAST_USED_STEP = 60_000;

export async function addDevice(
  env: Env,
  name: string,
  person: string,
  now = Date.now(),
): Promise<{ id: string; token: string }> {
  const id = crypto.randomUUID();
  const token = randomToken();
  await env.DB.prepare(
    `INSERT INTO devices (id, name, person, token_hash, created_at, last_used_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, name, person, await hash(token), now, now)
    .run();
  return { id, token };
}

export async function findDevice(
  env: Env,
  token: string,
  now = Date.now(),
): Promise<Device | null> {
  const row = await env.DB.prepare(
    'SELECT id, name, person, last_used_at AS lastUsed FROM devices WHERE token_hash = ?',
  )
    .bind(await hash(token))
    .first<Device & { lastUsed: number }>();
  if (!row) return null;
  if (now - row.lastUsed > LAST_USED_STEP) {
    await env.DB.prepare('UPDATE devices SET last_used_at = ? WHERE id = ?')
      .bind(now, row.id)
      .run();
  }
  return { id: row.id, name: row.name, person: row.person };
}

/** When the device was signed in, or 0 if it no longer is. */
export async function signedInAt(env: Env, id: string): Promise<number> {
  const row = await env.DB.prepare('SELECT created_at AS at FROM devices WHERE id = ?')
    .bind(id)
    .first<{ at: number }>();
  return row?.at ?? 0;
}

export async function listDevices(env: Env) {
  const { results } = await env.DB.prepare(
    'SELECT id, name, person, last_used_at AS lastUsed FROM devices ORDER BY last_used_at DESC',
  ).all<Device & { lastUsed: number }>();
  return results.map(({ lastUsed, ...device }) => ({
    ...device,
    lastUsedAt: new Date(lastUsed).toISOString(),
  }));
}

/** Removes the device, and with it its push registration. */
export async function removeDevice(env: Env, id: string): Promise<boolean> {
  const [, , removed] = await env.DB.batch([
    env.DB.prepare('DELETE FROM passkey_challenges WHERE device_id = ?').bind(id),
    env.DB.prepare('DELETE FROM push_registrations WHERE device_id = ?').bind(id),
    env.DB.prepare('DELETE FROM devices WHERE id = ?').bind(id),
  ]);
  return (removed?.meta.changes ?? 0) > 0;
}

export async function setPerson(env: Env, id: string, person: string) {
  await env.DB.prepare('UPDATE devices SET person = ? WHERE id = ?').bind(person, id).run();
}
