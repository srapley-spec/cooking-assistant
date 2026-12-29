import type { Adaptation } from '@cooking-assistant/core';

/** A meal's changes, for anywhere outside the private store: a reason can say who eats and why. */
export const withoutReasons = (
  adaptations: Omit<Adaptation, 'reason'>[] = [],
): Omit<Adaptation, 'reason'>[] =>
  adaptations.map(({ recipe, path, value }) => ({ recipe, path, value }));
