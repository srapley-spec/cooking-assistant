import limits from '../config/limits.json';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { limitedAttempt } from './attempts.ts';
import { sameSecret } from './tokens.ts';

/** Checks the household code. The only place that does. */
export async function checkHouseholdCode(env: Env, code: string, address: string): Promise<void> {
  const expected = env.HOUSEHOLD_CODE;
  if (!expected || expected.length < limits.minimumCodeLength) {
    throw new ApiError('unavailable', 'Sign-in is not set up yet.');
  }
  const judge = async () => ((await sameSecret(code, expected)) ? true : null);
  if (!(await limitedAttempt(env, address, judge))) {
    throw new ApiError('unauthorised', 'That code is not right.');
  }
}

/** The caller's address, as Cloudflare reports it. A client cannot set this header itself. */
export function callerAddress(request: Request): string {
  return request.headers.get('CF-Connecting-IP') ?? 'unknown';
}
