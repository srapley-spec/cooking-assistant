import type { ApiErrorCode } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';

/** How the cook object answers: an error's code may not survive being thrown between objects. */
export type Outcome<T> =
  { ok: true; value: T } | { ok: false; code: ApiErrorCode; message: string };

export async function outcome<T>(work: () => T | Promise<T>): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (thrown) {
    if (thrown instanceof ApiError) {
      return { ok: false, code: thrown.code, message: thrown.message };
    }
    throw thrown;
  }
}

export function unwrap<T>(result: Outcome<T>): T {
  if (result.ok) return result.value;
  throw new ApiError(result.code, result.message);
}
