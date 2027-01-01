/** What to have ready for a step, one line each. The plan and the cook both say it. */
import { omit, type StepIngredient } from '@cooking-assistant/core';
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

/** All there is of something that steps only take shares of: what each share was cut from. */
function wholeOf(part: StepIngredient, all: readonly StepIngredient[]): StepIngredient | undefined {
  const isWholeOut = all.some((one) => one.id === part.id && !one.part);
  if (isWholeOut || part.of === undefined) return undefined;
  return { ...omit(part, ['part', 'of']), quantity: part.of };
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
    const whole = wholeOf(one, all);
    return whole ? [inWords(whole)] : [];
  });
  return [...new Set(lines)];
}
