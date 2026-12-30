import {
  apiError,
  CONTRACT_VERSION,
  type ApiErrorCode,
  type Problem,
} from '@cooking-assistant/core';
import { ApiError } from './api-error.ts';

const STATUS: Record<ApiErrorCode, number> = {
  unauthorised: 401,
  'not-found': 404,
  invalid: 422,
  conflict: 409,
  'cap-reached': 429,
  'rate-limited': 429,
  unavailable: 503,
};

const YEAR_IN_SECONDS = 31_536_000;

/** Live and private data must never be kept by a cache on the way. */
const HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

export function json(body: object, status = 200): Response {
  return Response.json({ v: CONTRACT_VERSION, ...body }, { status, headers: HEADERS });
}

/**
 * For something that is never changed at its address, such as a photo. The device that asked may
 * keep it, so that a list of pictures is not fetched again each time. Nothing on the way may, and
 * the device asks again for a different sign-in.
 */
export function unchangingFile(content: Uint8Array, type: string): Response {
  const headers = { ...HEADERS, 'Content-Type': type, Vary: 'Authorization' };
  return new Response(content, {
    headers: { ...headers, 'Cache-Control': `private, max-age=${YEAR_IN_SECONDS}, immutable` },
  });
}

export function noContent(): Response {
  return new Response(null, { status: 204, headers: HEADERS });
}

export function errorResponse(code: ApiErrorCode, message: string, details?: Problem[]): Response {
  return Response.json(apiError(code, message, details), {
    status: STATUS[code],
    headers: HEADERS,
  });
}

/** Turns anything thrown into the error envelope. An unexpected error never leaks its text. */
export function fromThrown(thrown: unknown): Response {
  if (thrown instanceof ApiError) return errorResponse(thrown.code, thrown.message, thrown.details);
  console.error('Unexpected error', thrown instanceof Error ? thrown.name : typeof thrown);
  return errorResponse('unavailable', 'Something went wrong. Try again.');
}
