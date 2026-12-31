import type { FoodKind, FoodSafety } from '@cooking-assistant/core';

/** The foods of the food-safety table, as someone picks one for a probe. */
export const foodKindsIn = (table: FoodSafety | undefined): FoodKind[] =>
  Object.entries(table?.foods ?? {}).map(([id, { label = id, minimum, holdMinutes, sear }]) => ({
    ...{ id, label },
    ...(minimum !== undefined && { minimum }),
    ...(minimum !== undefined &&
      holdMinutes !== undefined && { hold: { minimum, minutes: holdMinutes } }),
    ...(sear && { sear }),
  }));
