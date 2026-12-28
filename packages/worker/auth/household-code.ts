import limits from '../config/limits.json';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { sameSecret } from './tokens.ts';

const MINUTE = 60_000;
const { perAddress, overall } = limits.codeAttempts;

/**
 * Checks the household code. The only place that does, so every page that accepts the code
 * shares one attempt limit.
 *
 * The attempt is written down before it is judged, so guesses sent in parallel are all counted.
 */
export async function checkHouseholdCode(
  env: Env,
  code: string,
  address: string,
  now = Date.now(),
): Promise<void> {
  const expected = env.HOUSEHOLD_CODE;
  if (!expected || expected.length < limits.minimumCodeLength) {
    throw new ApiError('unavailable', 'Sign-in is not set up yet.');
  }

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
  if (!(await sameSecret(code, expected))) {
    throw new ApiError('unauthorised', 'That code is not right.');
  }
  await forget();
  await env.DB.prepare('DELETE FROM code_attempts WHERE at <= ?')
    .bind(now - Math.max(perAddress.windowMinutes, overall.windowMinutes) * MINUTE)
    .run();
}

/** The caller's address, as Cloudflare reports it. A client cannot set this header itself. */
export function callerAddress(request: Request): string {
  return request.headers.get('CF-Connecting-IP') ?? 'unknown';
}
