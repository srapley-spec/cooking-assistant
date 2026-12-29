import type { Env } from '../env.ts';

export interface Asked {
  /** The signed-in device adding a passkey, or null when somebody is signing in. */
  device: string | null;
  /** Whose passkey is being added, or null when somebody is signing in. */
  person: string | null;
  address: string;
}

export interface OpenLimits {
  perAddress: number;
  overall: number;
}

/**
 * Keeps a question until it is answered or late. False if too many are open: anybody can ask for
 * one, so without a limit a stranger could fill the store.
 */
export async function keepChallenge(
  env: Env,
  challenge: string,
  { device, person, address }: Asked,
  { until, limits, now = Date.now() }: { until: number; limits: OpenLimits; now?: number },
): Promise<boolean> {
  await env.DB.prepare('DELETE FROM passkey_challenges WHERE expires_at <= ?').bind(now).run();
  const { meta } = await env.DB.prepare(
    `INSERT INTO passkey_challenges (challenge, device_id, address, expires_at, person)
     SELECT ?1, ?2, ?3, ?4, ?7
     WHERE (SELECT COUNT(*) FROM passkey_challenges WHERE address = ?3) < ?5
       AND (SELECT COUNT(*) FROM passkey_challenges) < ?6`,
  )
    .bind(challenge, device, address, until, limits.perAddress, limits.overall, person)
    .run();
  return meta.changes > 0;
}

/** True once at most, and only for the device and the person the question was put to. */
export async function takeChallenge(
  env: Env,
  challenge: string,
  { device, person }: Omit<Asked, 'address'>,
  now = Date.now(),
): Promise<boolean> {
  const { meta } = await env.DB.prepare(
    'DELETE FROM passkey_challenges WHERE challenge = ? AND device_id IS ? AND person IS ? AND expires_at > ?',
  )
    .bind(challenge, device, person, now)
    .run();
  return meta.changes > 0;
}
