/**
 * How a recipe that contains an allergen could be made without it. It is only ever a suggestion for
 * the next time: the recipe still contains the allergen, in every filter and every warning.
 */
import { omit } from '../lookup.ts';
import type { Problem } from '../problem.ts';
import type { Ingredient, Recipe, RecipeMap } from '../types.ts';
import {
  allergenInRecipe,
  ALLERGENS,
  everyRecipeIn,
  listedAsHaving,
  type Allergen,
} from './allergens.ts';

export interface Swap {
  /** The ingredient, as the recipe names it. */
  item: string;
  /** Undefined when it is left out. */
  use: string | undefined;
}

export interface Way {
  recipe: Recipe;
  swaps: Swap[];
  notes: string[];
  /** Foods that would still have the allergen. With any of these it is no way at all. */
  gaps: string[];
  /** Foods whose packets have to be read once the swaps are made. */
  check: string[];
  /** What the recipe lists of its own accord, which no swap can be shown to deal with. */
  listed: string[];
}

export interface DishWay {
  ways: Way[];
  /** The same for the whole dish. */
  check: string[];
  /** Parts of the dish that nobody has checked. */
  parts: string[];
}

type Written = NonNullable<Recipe['canBeMadeFree']>[number];

/** Every swap that is said is tried, so two for one ingredient both have to work. */
const swapped = (ingredient: Ingredient, { swaps }: Written): Ingredient[] => {
  const its = swaps.filter((one) => one.ingredient === ingredient.id);
  if (its.length === 0) return [ingredient];
  return its.flatMap(({ use }) => (use === undefined ? [] : [{ id: ingredient.id, item: use }]));
};

/** Only the ingredients, without what the recipe or a person says of them all. */
const holding = (recipe: Recipe, ingredients: Ingredient[]): Recipe => ({
  ...omit(recipe, ['contains', 'checkedFree']),
  ingredients,
});

/** A swap for the leeks says nothing about where the gluten the recipe lists is. */
const swapsOneThatMayHaveIt = (recipe: Recipe, { swaps }: Written, allergen: Allergen): boolean =>
  recipe.ingredients
    .filter(({ id }) => swaps.some(({ ingredient }) => ingredient === id))
    .some((one) => allergenInRecipe(holding(recipe, [one]), allergen).foods.length > 0);

/** What the recipe says, tried out: the same words that find the allergen look at what is left. */
export function wayIn(recipe: Recipe, allergen: Allergen): Way | undefined {
  const written = recipe.canBeMadeFree?.find((one) => one.allergen === allergen.id);
  const now = allergenInRecipe(recipe, allergen);
  if (!written || now.status !== 'contains') return undefined;
  const swaps = written.swaps.flatMap(({ ingredient, use }) => {
    const item = recipe.ingredients.find(({ id }) => id === ingredient)?.item;
    return item === undefined ? [] : [{ item, use }];
  });
  const left = allergenInRecipe(
    holding(
      recipe,
      recipe.ingredients.flatMap((one) => swapped(one, written)),
    ),
    allergen,
  );
  const stillIn = left.status === 'contains' ? left.foods : [];
  return {
    ...{ recipe, swaps, notes: written.notes ?? [] },
    gaps: swapsOneThatMayHaveIt(recipe, written, allergen) ? stillIn : now.foods,
    check: left.status === 'unchecked' ? left.foods : [],
    listed: listedAsHaving(recipe, allergen),
  };
}

/** Undefined unless everything in the dish that has the allergen can be made without it. */
export function wayInDish(
  recipe: Recipe,
  recipes: RecipeMap,
  allergen: Allergen,
): DishWay | undefined {
  const ways: Way[] = [];
  const check: string[] = [];
  const parts: string[] = [];
  for (const one of everyRecipeIn(recipe, recipes) ?? []) {
    const { status, foods } = allergenInRecipe(one, allergen);
    if (status === 'unchecked') {
      check.push(...foods);
      if (one !== recipe) parts.push(one.name);
    }
    if (status !== 'contains') continue;
    const way = wayIn(one, allergen);
    if (!way || way.gaps.length > 0) return undefined;
    ways.push(way);
    check.push(...way.check);
  }
  return ways.length > 0 ? { ways, check: [...new Set(check)], parts } : undefined;
}

/** What is wrong with the ways an assistant wrote. A person's own are shown or not, never refused. */
export const wayProblems = (recipe: Recipe): Problem[] =>
  (recipe.canBeMadeFree ?? []).flatMap(({ allergen: id, swaps }, index) => {
    const path = `canBeMadeFree/${index}`;
    const allergen = ALLERGENS.find((one) => one.id === id);
    if (!allergen) return [{ path, message: `"${id}" is not an allergen the app keeps track of` }];
    const known = recipe.ingredients.map((one) => one.id);
    const unknown = swaps.filter(({ ingredient }) => !known.includes(ingredient));
    const way = wayIn(recipe, allergen);
    return [
      ...unknown.map((one) => ({ path, message: `there is no ingredient "${one.ingredient}"` })),
      ...(way ? [] : [{ path, message: `nothing in it has ${allergen.name}, so leave this out` }]),
      ...(way?.gaps ?? []).map((food) => ({
        path,
        message: `it would still have ${allergen.name}, in: ${food}`,
      })),
    ];
  });

/** A draft without the ways that would not work, so that one of them never costs the whole draft. */
export function withWaysThatWork(recipe: Recipe): Recipe {
  if (!recipe.canBeMadeFree) return recipe;
  const working = recipe.canBeMadeFree.filter(
    (one) => wayProblems({ ...recipe, canBeMadeFree: [one] }).length === 0,
  );
  const rest = omit(recipe, ['canBeMadeFree']);
  return working.length > 0 ? { ...rest, canBeMadeFree: working } : rest;
}

/** One swap in a sentence, wherever it is said. */
export const saySwap = ({ item, use }: Swap): string =>
  use === undefined ? `Leave out: ${item}.` : `Instead of ${item}, use ${use}.`;

/** What is written about one recipe, a sentence at a time. */
export const sayWay = ({ swaps, notes }: Pick<Way, 'swaps' | 'notes'>): string[] => [
  ...swaps.map(saySwap),
  ...notes,
];

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' });

const sayListed = ({ listed }: Way): string[] =>
  listed.length === 0
    ? []
    : [`The recipe lists ${list.format(listed)}, so make sure that nothing else in it has any.`];

/** Everything to do for the whole dish. The screen and an assistant reading aloud both say this. */
export const sayDishWay = (recipe: Recipe, { ways, check, parts }: DishWay): string[] => [
  ...ways.flatMap((way) =>
    [...sayWay(way), ...sayListed(way)].map((line) =>
      way.recipe === recipe ? line : `${way.recipe.name}: ${line}`,
    ),
  ),
  ...(check.length > 0 ? [`Read the packet for: ${list.format(check)}.`] : []),
  ...(parts.length > 0 ? [`Parts nobody has checked: ${list.format(parts)}.`] : []),
];
