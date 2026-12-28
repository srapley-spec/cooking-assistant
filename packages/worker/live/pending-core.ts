/**
 * A stand-in for a core function that is not written yet (docs/stories/slice-1.md item 10).
 * Delete this file and import `forecast` from core when it lands.
 */
import type { ProbeForecast } from '@cooking-assistant/core';

/** No forecast yet: every screen already has to show "check by hand" for null. */
export function forecast(): ProbeForecast | null {
  return null;
}
