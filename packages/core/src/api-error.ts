/** The error envelope every Worker endpoint answers with (docs/interfaces.md section 2). */

import type { Problem } from './problem.ts';

export const CONTRACT_VERSION = 1;

export const API_ERROR_CODES = [
  'unauthorised',
  'not-found',
  'invalid',
  'conflict',
  'cap-reached',
  'rate-limited',
  'unavailable',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export interface ApiErrorBody {
  v: typeof CONTRACT_VERSION;
  error: {
    code: ApiErrorCode;
    message: string;
    /** With `invalid`: each thing that is wrong, and where. */
    details?: Problem[];
  };
}

export function apiError(
  code: ApiErrorCode,
  message: string,
  details: Problem[] = [],
): ApiErrorBody {
  return {
    v: CONTRACT_VERSION,
    error: { code, message, ...(details.length > 0 && { details }) },
  };
}

/** True for an error envelope of any version: readers ignore fields they do not know. */
export function isApiError(body: unknown): body is ApiErrorBody {
  if (typeof body !== 'object' || body === null || !('error' in body)) return false;
  const { error } = body;
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    API_ERROR_CODES.some((code) => code === error.code)
  );
}
