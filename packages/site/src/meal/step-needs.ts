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

/** The shares of one thing put back together, where no step has the whole of it out. */
function wholeOf(id: string, all: readonly StepIngredient[]): StepIngredient | undefined {
  const parts = all.filter((one) => one.id === id && one.part);
  const [first] = parts;
  if (!first || parts.length < all.filter((one) => one.id === id).length) return undefined;
  const total = parts.reduce((sum, { quantity = 0 }) => sum + quantity, 0);
  const { part: _, ...whole } = first;
  return { ...whole, quantity: Number(total.toPrecision(3)) };
}

/**
 * What to get out before starting, for steps that are read together: each thing once and whole.
 * Something that steps only take shares of is listed where the first share is taken, as all of them.
 */
export function needsAmong(steps: readonly Using[]): string[] {
  const all = steps.flatMap(({ ingredients = [] }) => ingredients);
  const lines = all.flatMap((one) => {
    if (one.again) return [];
    if (!one.part) return [inWords(one)];
    const whole = wholeOf(one.id, all);
    return whole ? [inWords(whole)] : [];
  });
  return [...new Set(lines)];
}
