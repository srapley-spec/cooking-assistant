import { ApiError } from '../api/api-error.ts';

/** For a save that changed no row: someone else saved first, so nothing may be overwritten. */
export function requireSaved({ meta }: D1Result): void {
  if (meta.changes > 0) return;
  throw new ApiError('conflict', 'Someone else changed this first. Load it again.');
}
