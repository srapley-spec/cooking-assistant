import { hash } from '../auth/tokens.ts';
import type { Env } from '../env.ts';

export interface NewInvite {
  person: string;
  kind: string;
  /** The signed-in device that made it. */
  device: string;
  until: number;
}

/** Takes the place of an earlier one of the same kind for the same person. */
export async function keepInvite(
  env: Env,
  secret: string,
  { person, kind, device, until }: NewInvite,
): Promise<void> {
  await env.DB.prepare(
    `INSERT OR REPLACE INTO invites (secret_hash, person, kind, device_id, expires_at)
     VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(await hash(secret), person, kind, device, until)
    .run();
}

/** Who it was for. It is then gone, so of two devices with the same invite one gets in. */
export async function takeInvite(
  env: Env,
  secret: string,
  now = Date.now(),
): Promise<string | null> {
  const taken = await env.DB.prepare(
    'DELETE FROM invites WHERE secret_hash = ? AND expires_at > ? RETURNING person',
  )
    .bind(await hash(secret), now)
    .first<{ person: string }>();
  return taken?.person ?? null;
}
