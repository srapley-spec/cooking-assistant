/** How much of a dish to make: enough for the people eating, or what you have of one ingredient makes. */
import { lookup } from '../lookup.ts';
import type { Ingredient, Plan, Recipe, RecipeMap } from '../types.ts';
import { adaptRecipes } from './adapt.ts';
import { hasFixedAmounts } from './fixed-amounts.ts';
import { batchesIn } from './portions.ts';
import { flatten, resolveRecipe } from './resolve.ts';

/** What a person said about one dish. */
export type HowMuch = NonNullable<Plan['amounts']>[string];

export type KeyIngredient = Ingredient & { quantity: number };

const canBeKey = (ingredient: Ingredient): ingredient is KeyIngredient =>
  ingredient.quantity !== undefined && ingredient.scales !== false && !ingredient.when;

/** What a recipe can be sized by, the likeliest first. Everybody has to be having it. */
export function keyIngredients({ ingredients, keyIngredient }: Recipe): KeyIngredient[] {
  const all = ingredients.filter(canBeKey);
  return [
    ...all.filter(({ id }) => id === keyIngredient),
    ...all.filter(({ id }) => id !== keyIngredient),
  ];
}

/** The portions an answer comes to, or `undefined` if it cannot be followed. */
export function portionsAsked(
  recipe: Recipe,
  asked: HowMuch | undefined,
  wanted: number,
): number | undefined {
  if (asked?.by !== 'ingredient') return asked && wanted;
  const key = keyIngredients(recipe).find(({ id }) => id === asked.ingredient);
  return key && (recipe.serves * asked.quantity) / key.quantity;
}

/** Whether a tin, a dish or a number of batches goes with the amounts as written. */
export const isMadeToASize = (recipe: Recipe, parts: readonly Recipe[]): boolean =>
  batchesIn(recipe) !== undefined || hasFixedAmounts(recipe, parts);

export interface HowMuchQuestion {
  /** As this meal has it. */
  recipe: Recipe;
  /** Never empty. */
  keys: KeyIngredient[];
  /** To be picked already when it is asked, for a person to agree to or change. */
  likely: HowMuch;
  /** What was said, if it still can be followed. Without it, somebody has still to be asked. */
  answer: HowMuch | undefined;
}

/**
 * What to ask before this meal is cooked. Null for a meal of several dishes, which is made for the
 * people coming, and for a dish with no amount to change.
 */
export function howMuchToAsk(plan: Plan, written: RecipeMap): HowMuchQuestion | null {
  const [dish, another] = plan.courses.flatMap(({ dishes }) => dishes);
  if (dish === undefined || another !== undefined) return null;
  const resolution = resolveRecipe(dish, adaptRecipes(written, plan.adaptations ?? []).recipes);
  if (!resolution.ok) return null;
  const { recipe, parts } = resolution.resolved;
  const keys = keyIngredients(recipe);
  const [key] = keys;
  if (!key) return null;
  const inside = parts.flatMap(flatten).map((part) => part.recipe);
  const asked = lookup(plan.amounts ?? {}, dish);
  return {
    ...{ recipe, keys },
    likely: isMadeToASize(recipe, inside)
      ? { by: 'ingredient', ingredient: key.id, quantity: key.quantity }
      : { by: 'people' },
    answer: portionsAsked(recipe, asked, plan.headCount) === undefined ? undefined : asked,
  };
}
