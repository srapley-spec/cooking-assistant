import type { Problem } from '@cooking-assistant/core';
import { ApiError } from './api-error.ts';

/** Refuses a document that has anything wrong with it, and says what. */
export function refuseProblems(message: string, problems: Problem[]): void {
  if (problems.length > 0) throw new ApiError('invalid', message, problems);
}
