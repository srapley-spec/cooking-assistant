import type { Library, Plan } from '@cooking-assistant/core';
import { mealName } from '../library/library-text.ts';

/** What to call a planned meal on its own screens. */
export const nameOf = (plan: Plan, library: Library): string =>
  mealName(
    plan,
    plan.courses.flatMap(({ dishes }) => dishes),
    library,
  );
