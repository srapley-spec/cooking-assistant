import type { Ingredient, Recipe } from '../types.ts';
import { applies, chosenOptions, type ChosenOption, type Selection } from './choose.ts';
import { countedIn } from './eaters.ts';
import { inWholes, hasFixedAmounts, isUncut } from './fixed-amounts.ts';

const batchesIn = (recipe: Recipe): number | undefined =>
  recipe.steps.find(({ repeat }) => repeat)?.repeat?.times;

/** How many batches are made, as a multiple of how many the recipe was written for. */
const batchFactor = (written: Recipe, adapted: Recipe) =>
  (batchesIn(adapted) ?? 1) / (batchesIn(written) ?? 1);

/**
 * How many people the recipe feeds at this meal. The number having it, except that a recipe made in
 * batches feeds what its batches make, and one with fixed amounts feeds what it was written for: changing
 * that is a person's decision.
 */
export function feeds(written: Recipe, adapted: Recipe, headCount: number): number {
  if (batchesIn(written) === undefined && !hasFixedAmounts(adapted)) return headCount;
  return adapted.serves * batchFactor(written, adapted);
}

export interface ScaledIngredient extends Ingredient {
  recipeId: string;
  /** Set when only some people have this, or each option has its own share. */
  shares?: (ChosenOption & { quantity: number })[];
}

function sharesOf(recipe: Recipe, quantity: number, selection: Selection, of: number) {
  const split = (recipe.choices ?? []).filter((choice) => choice.split);
  return split.flatMap((choice) => {
    const chosen = choice.options
      .flatMap(({ id }) => chosenOptions(recipe, { [choice.id]: id }, selection))
      .filter(({ headCount }) => headCount > 0);
    return chosen.map((option) => ({ ...option, quantity: (quantity * option.headCount) / of }));
  });
}

/** Of the people counted, the fraction who have the options this ingredient is limited to. */
function fractionWanting(recipe: Recipe, { when }: Ingredient, selection: Selection, of: number) {
  const isSplit = (id: string) => recipe.choices?.find((choice) => choice.id === id)?.split;
  return chosenOptions(recipe, when, selection)
    .filter(({ choiceId }) => isSplit(choiceId))
    .reduce((fraction, { headCount }) => fraction * (headCount / of), 1);
}

export interface Portions {
  written: Recipe;
  adapted: Recipe;
  /** How many people are having it. */
  headCount: number;
  selection: Selection;
}

/** Each option is measured out apart, so the whole is no less than any one choice comes to. */
const atLeast = (quantity: number, shares: NonNullable<ScaledIngredient['shares']>): number =>
  Math.max(
    quantity,
    ...[...Map.groupBy(shares, ({ choiceId }) => choiceId).values()].map((options) =>
      options.reduce((sum, share) => sum + share.quantity, 0),
    ),
  );

/** What a recipe needs at this meal: options nobody chose left out, quantities scaled. */
export function scaleIngredients(portions: Portions): ScaledIngredient[] {
  const { written, adapted, headCount, selection } = portions;
  const factor = feeds(written, adapted, headCount) / adapted.serves;
  const counted = countedIn(adapted, selection) ?? headCount;
  return adapted.ingredients
    .filter(({ when }) => applies(when, selection))
    .map((ingredient) => {
      const { quantity, scales = true, when } = ingredient;
      const base = { ...ingredient, recipeId: adapted.id };
      if (quantity === undefined || !scales) return base;
      const wanted = fractionWanting(adapted, ingredient, selection, counted);
      const scaled = quantity * factor * wanted;
      const whole = inWholes(ingredient, scaled);
      if (when) return { ...base, quantity: whole };
      const shares = sharesOf(adapted, scaled, selection, counted).map((share) => ({
        ...share,
        quantity: inWholes(ingredient, share.quantity),
      }));
      if (shares.length === 0) return { ...base, quantity: whole };
      return { ...base, quantity: isUncut(ingredient) ? atLeast(whole, shares) : whole, shares };
    });
}
