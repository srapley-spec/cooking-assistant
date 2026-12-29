/** What a person has checked: how it is written down, and what makes it no longer true. */
import { lookup, omit } from '../lookup.ts';
import type { Ingredient, Recipe, RecipeMap } from '../types.ts';
import { allergenInRecipe, ALLERGENS, inWordsOf } from './allergens.ts';

/** For whatever was not said by a person: a draft an assistant wrote, or a recipe since changed. */
export const withoutChecks = <T extends Recipe>(
  recipe: T,
): Omit<T, 'checkedFree' | 'checkedFoods'> => omit(recipe, ['checkedFree', 'checkedFoods']);

/**
 * What a person says having read the packets, or takes back. `foods` are the ones they were shown
 * whose names say otherwise, and that they say do not have it.
 */
export function withCheck(
  recipe: Recipe,
  allergen: string,
  on: boolean,
  foods: readonly string[] = [],
): Recipe {
  const free = (recipe.checkedFree ?? []).filter((id) => id !== allergen);
  const others = (recipe.checkedFoods ?? []).filter((one) => one.allergen !== allergen);
  const checkedFoods = on ? [...others, ...foods.map((food) => ({ allergen, food }))] : others;
  return {
    ...omit(recipe, ['checkedFoods']),
    checkedFree: on ? [...free, allergen] : free,
    ...(checkedFoods.length > 0 && { checkedFoods }),
  };
}

const wordsOfIngredient = ({ item, amount, note, pack }: Ingredient): string =>
  [item, amount, note, pack].filter((one) => one !== undefined).join('\n');

/** Every word somebody reads when they check a recipe: its ingredients, its method, its choices. */
export const whatIsChecked = ({ summary, ingredients, steps, choices = [] }: Recipe): string[] => [
  ...new Set([
    ...ingredients.map(wordsOfIngredient),
    ...[
      summary,
      ...steps.flatMap(({ text, detail = [], endText, setting }) => [
        ...[text, endText, setting?.note],
        ...detail,
      ]),
      ...choices.flatMap(({ label, options }) => [
        label,
        ...options.flatMap((option) => [option.label, option.detail]),
      ]),
    ].filter((one) => one !== undefined),
  ]),
];

/** Whether a recipe says nothing that was not there to be read. */
export const isAllSeen = (recipe: Recipe, seen: readonly string[]): boolean =>
  whatIsChecked(recipe).every((words) => seen.includes(words));

/** What was said of one food stays true until that food is changed, or put in again. */
function foodsStillChecked(before: Recipe, { ingredients, checkedFoods = [] }: Recipe) {
  const known = before.ingredients.map(wordsOfIngredient);
  const fresh = ingredients.filter((one) => !known.includes(wordsOfIngredient(one)));
  return checkedFoods.filter(({ allergen: id, food }) => {
    const allergen = ALLERGENS.find((one) => one.id === id);
    const isIn = (one: Ingredient) =>
      allergen && inWordsOf(one, allergen).some((words) => words.food === food);
    return !fresh.some(isIn);
  });
}

/**
 * What was checked was the recipe as it was. With anything new in it, nobody has checked it, and
 * a check on a recipe that had the allergen in it was never true.
 */
export function withChecksStillTrue(before: Recipe | undefined, after: Recipe): Recipe {
  if (!before || !(after.checkedFree || after.checkedFoods)) return after;
  if (!isAllSeen(after, whatIsChecked(before))) {
    const checkedFoods = foodsStillChecked(before, after);
    return { ...withoutChecks(after), ...(checkedFoods.length > 0 && { checkedFoods }) };
  }
  if (!after.checkedFree) return after;
  const had = ALLERGENS.filter((one) => allergenInRecipe(before, one).status === 'contains');
  const checkedFree = after.checkedFree.filter((id) => !had.some((one) => one.id === id));
  return { ...after, checkedFree };
}

/** The same for every recipe, where changes for one meal or by an assistant have been made to them. */
export const checksStillTrueIn = (before: RecipeMap, after: RecipeMap): RecipeMap =>
  Object.fromEntries(
    Object.entries(after).map(([id, recipe]) => [
      id,
      withChecksStillTrue(lookup(before, id), recipe),
    ]),
  );
