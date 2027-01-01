import type { Ingredient, Recipe } from '../types.ts';
import { applies, chosenOptions, type ChosenOption, type Selection } from './choose.ts';
import { countedIn } from './eaters.ts';
import { inWholes, isUncut } from './fixed-amounts.ts';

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
  recipe: Recipe;
  /** How many portions are made, which can be more than are eating. */
  makes: number;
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
  const { recipe, makes, selection } = portions;
  const factor = makes / recipe.serves;
  const counted = countedIn(recipe, selection) ?? makes;
  return recipe.ingredients
    .filter(({ when }) => applies(when, selection))
    .map((ingredient) => {
      const { quantity, scales = true, when } = ingredient;
      const base = { ...ingredient, recipeId: recipe.id };
      if (quantity === undefined || !scales) return base;
      const wanted = fractionWanting(recipe, ingredient, selection, counted);
      const scaled = quantity * factor * wanted;
      const whole = scaled === quantity ? scaled : inWholes(ingredient, scaled);
      if (when) return { ...base, quantity: whole };
      const shares = sharesOf(recipe, scaled, selection, counted).map((share) => ({
        ...share,
        quantity: inWholes(ingredient, share.quantity),
      }));
      if (shares.length === 0) return { ...base, quantity: whole };
      return { ...base, quantity: isUncut(ingredient) ? atLeast(whole, shares) : whole, shares };
    });
}
