/**
 * The one limit on guessing a way in. The household code and invites share it, so trying one does
 * not leave a full set of tries for the other.
 *
 * The attempt is written down before it is judged, so guesses sent in parallel are all counted.
 */
import limits from '../config/limits.json';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';

const MINUTE = 60_000;
const { perAddress, overall } = limits.codeAttempts;

/** What `judge` finds, which is null for a wrong guess. Only a wrong guess counts. */
export async function limitedAttempt<Found>(
  env: Env,
  address: string,
  judge: () => Promise<Found | null>,
  now = Date.now(),
): Promise<Found | null> {
  const attempt = await env.DB.prepare(
    'INSERT INTO code_attempts (address, at) VALUES (?, ?) RETURNING id',
  )
    .bind(address, now)
    .first<{ id: number }>();
  const forget = () =>
    env.DB.prepare('DELETE FROM code_attempts WHERE id = ?')
      .bind(attempt?.id ?? -1)
      .run();

  const counts = await env.DB.prepare(
    `SELECT
       COUNT(CASE WHEN address = ?1 AND at > ?2 THEN 1 END) AS fromAddress,
       COUNT(CASE WHEN at > ?3 THEN 1 END) AS fromAnywhere
     FROM code_attempts`,
  )
    .bind(address, now - perAddress.windowMinutes * MINUTE, now - overall.windowMinutes * MINUTE)
    .first<{ fromAddress: number; fromAnywhere: number }>();

  if (!counts || counts.fromAddress > perAddress.max || counts.fromAnywhere > overall.max) {
    await forget();
    throw new ApiError('rate-limited', 'Too many wrong codes. Wait a while and try again.');
  }
  const found = await judge();
  if (found === null) return null;
  await forget();
  await env.DB.prepare('DELETE FROM code_attempts WHERE at <= ?')
    .bind(now - Math.max(perAddress.windowMinutes, overall.windowMinutes) * MINUTE)
    .run();
  return found;
}
