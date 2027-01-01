/** How much of a dish to make: enough for the people eating, or what you have of one ingredient makes. */
import { lookup } from '../lookup.ts';
import type { Ingredient, Plan, Recipe, RecipeMap } from '../types.ts';
import { adaptRecipes } from './adapt.ts';
import { hasFixedAmounts } from './fixed-amounts.ts';
import { batchesIn, portionsMade } from './portions.ts';
import { asWritten, flatten, resolveRecipe } from './resolve.ts';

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

/**
 * The portions an answer comes to, or `undefined` if it cannot be followed: the ingredient has gone,
 * or is measured in another unit by now, and 6 leeks are not 6 g of leeks.
 */
export function portionsAsked(
  recipe: Recipe,
  asked: HowMuch | undefined,
  wanted: number,
): number | undefined {
  if (asked?.by !== 'ingredient') return asked && wanted;
  const key = keyIngredients(recipe).find(
    ({ id, unit }) => id === asked.ingredient && unit === asked.unit,
  );
  return key && (recipe.serves * asked.quantity) / key.quantity;
}

/** Whether a tin, a dish or a number of batches goes with the amounts as written. */
export const isMadeToASize = (recipe: Recipe, parts: readonly Recipe[]): boolean =>
  batchesIn(recipe) !== undefined || hasFixedAmounts(recipe, parts);

/** An answer that goes by one ingredient, in the unit the recipe has it in. */
export const fromKey = ({ id, unit, quantity }: KeyIngredient): HowMuch => ({
  ...{ by: 'ingredient', ingredient: id, quantity },
  ...(unit !== undefined && { unit }),
});

/** A change of size leaves an amount that a person could weigh, and not 266.66666666666663 g. */
const atSize = (key: KeyIngredient, size: number): KeyIngredient =>
  size === 1 ? key : { ...key, quantity: Number((key.quantity * size).toPrecision(4)) };

export interface HowMuchQuestion {
  /** As this meal has it. */
  recipe: Recipe;
  /**
   * Never empty. For a dish made to a size, with as much of each as this meal uses if nobody says:
   * half of what was written when it has two of the four batches.
   */
  keys: KeyIngredient[];
  /** To be picked already when it is asked, for a person to agree to or change. */
  likely: HowMuch;
  /** What was said, if it still can be followed. Without it, somebody has still to be asked. */
  answer: HowMuch | undefined;
}

/** What to ask about one dish of a meal. Nothing, for a dish with no amount to change. */
function askAbout(
  dish: string,
  plan: Plan,
  { written, adapted }: Record<'written' | 'adapted', RecipeMap>,
): HowMuchQuestion[] {
  const resolution = resolveRecipe(dish, adapted);
  if (!resolution.ok) return [];
  const { resolved } = resolution;
  const { recipe, parts } = resolved;
  const inside = parts.flatMap(flatten).map((part) => part.recipe);
  const asked = lookup(plan.amounts ?? {}, dish);
  const isSized = isMadeToASize(recipe, inside);
  const usual = portionsMade(asWritten(recipe, written), resolved, plan.headCount);
  const keys = keyIngredients(recipe).map((key) =>
    atSize(key, isSized ? usual / recipe.serves : 1),
  );
  const [key] = keys;
  if (!key) return [];
  const likely: HowMuch = isSized ? fromKey(key) : { by: 'people' };
  const canFollow = portionsAsked(recipe, asked, plan.headCount) !== undefined;
  return [{ recipe, keys, likely, answer: canFollow ? asked : undefined }];
}

export const dishesOf = ({ courses }: Pick<Plan, 'courses'>): string[] => [
  ...new Set(courses.flatMap(({ dishes }) => dishes)),
];

/** What to ask before this meal is cooked, by dish. Empty when no amount in it can change. */
export function howMuchToAsk(plan: Plan, written: RecipeMap): HowMuchQuestion[] {
  const { recipes: adapted } = adaptRecipes(written, plan.adaptations ?? []);
  return dishesOf(plan).flatMap((dish) => askAbout(dish, plan, { written, adapted }));
}
