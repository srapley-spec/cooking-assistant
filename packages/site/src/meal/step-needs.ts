/** What to have ready for a step, one line each. The plan and the cook both say it. */
import type { StepIngredient } from '@cooking-assistant/core';
import { formatIngredient, formatQuantity } from '../format/quantity.ts';

interface Using {
  /** Missing from a cook that began before steps carried it. */
  ingredients?: StepIngredient[] | undefined;
}

/** What a quantity covers, when that is more than the one step it is read in. */
function coverage({ batches, shared, quantity }: StepIngredient): string {
  if (batches !== undefined) return `, for all ${batches} batches`;
  return shared && quantity !== undefined ? ', in all' : '';
}

/** A step's own share reads as a share, so that nobody takes it for another thing to get out. */
const inWords = (ingredient: StepIngredient): string =>
  ingredient.part
    ? `${formatQuantity(ingredient)} of the ${ingredient.item}`
    : formatIngredient(ingredient) + coverage(ingredient);

/** Everything the step uses. */
export const stepNeeds = ({ ingredients = [] }: Using): string[] => ingredients.map(inWords);

/** Only what no earlier step had out already, for a list where the steps are read together. */
export const newNeeds = ({ ingredients = [] }: Using): string[] =>
  ingredients.filter(({ again }) => !again).map(inWords);

/** What to get out before starting: each thing once and whole, with no step's share of it. */
export const wholeNeeds = ({ ingredients = [] }: Using): string[] =>
  ingredients.filter(({ again, part }) => !again && !part).map(inWords);
