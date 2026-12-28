import { apiError, type ApiErrorCode } from '@cooking-assistant/core';

const STATUS: Record<ApiErrorCode, number> = {
  unauthorised: 401,
  'not-found': 404,
  invalid: 422,
  conflict: 409,
  'cap-reached': 429,
  'rate-limited': 429,
  unavailable: 503,
};

export function errorResponse(code: ApiErrorCode, message: string): Response {
  return Response.json(apiError(code, message), { status: STATUS[code] });
}
