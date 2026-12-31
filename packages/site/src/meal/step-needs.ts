/** What to have ready for a step, one line each. The plan and the cook both say it. */
import type { StepIngredient } from '@cooking-assistant/core';
import { formatIngredient } from '../format/quantity.ts';

interface Using {
  /** Missing from a cook that began before steps carried it. */
  ingredients?: StepIngredient[] | undefined;
}

/** Recipes state quantities for every batch together, so a batch's step has to say that. */
const inWords = ({ batches, ...ingredient }: StepIngredient): string =>
  formatIngredient(ingredient) + (batches === undefined ? '' : `, for all ${batches} batches`);

/** Everything the step uses. */
export const stepNeeds = ({ ingredients = [] }: Using): string[] => ingredients.map(inWords);

/** Only what no earlier step had out already, for a list where the steps are read together. */
export const newNeeds = ({ ingredients = [] }: Using): string[] =>
  ingredients.filter(({ again }) => !again).map(inWords);
