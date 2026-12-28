import type { ApiErrorCode } from '@cooking-assistant/core';

/** Thrown anywhere in the Worker to answer with one of the contract's error codes. */
export class ApiError extends Error {
  readonly code: ApiErrorCode;

  constructor(code: ApiErrorCode, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}
