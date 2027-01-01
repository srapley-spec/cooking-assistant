import { hasFixedAmounts, type Recipe } from '@cooking-assistant/core';

/** How many it is for, and whether its amounts stay the same whoever is eating. */
export const servesFacts = (recipe: Recipe): string[] => [
  `Serves ${recipe.serves}`,
  ...(hasFixedAmounts(recipe) ? ['Amounts stay as written'] : []),
];
