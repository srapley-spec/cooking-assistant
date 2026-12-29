import type { ApiErrorCode, Problem } from '@cooking-assistant/core';

/** Thrown anywhere in the Worker to answer with one of the contract's error codes. */
export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly details: Problem[];

  constructor(code: ApiErrorCode, message: string, details: Problem[] = []) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.details = details;
  }
}
