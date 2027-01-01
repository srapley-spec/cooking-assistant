import { isMadeWhole, type Recipe } from '@cooking-assistant/core';

/** How many it is for, and whether its amounts stay the same whoever is eating. */
export const servesFacts = (recipe: Recipe): string[] => [
  `Serves ${recipe.serves}`,
  ...(isMadeWhole(recipe) ? ['Made whole'] : []),
];
