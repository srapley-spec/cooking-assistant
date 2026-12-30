/**
 * How a recipe that contains an allergen could be made without it. It is only ever a suggestion for
 * the next time: the recipe still contains the allergen, in every filter and every warning.
 */
import { omit } from '../lookup.ts';
import type { Problem } from '../problem.ts';
import type { Ingredient, Recipe, RecipeMap } from '../types.ts';
import { allergenInRecipe, ALLERGENS, everyRecipeIn, type Allergen } from './allergens.ts';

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
}

export interface DishWay {
  ways: Way[];
  /** The same for the whole dish. */
  check: string[];
}

type Written = NonNullable<Recipe['canBeMadeFree']>[number];

const swapped = (ingredient: Ingredient, { swaps }: Written): Ingredient[] => {
  const swap = swaps.find((one) => one.ingredient === ingredient.id);
  if (!swap) return [ingredient];
  return swap.use === undefined ? [] : [{ id: ingredient.id, item: swap.use }];
};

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
    {
      ...omit(recipe, ['contains', 'checkedFree']),
      ingredients: recipe.ingredients.flatMap((one) => swapped(one, written)),
    },
    allergen,
  );
  const stillIn = left.status === 'contains' ? left.foods : [];
  return {
    ...{ recipe, swaps, notes: written.notes ?? [] },
    gaps: swaps.length === 0 ? now.foods : stillIn,
    check: left.status === 'unchecked' ? left.foods : [],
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
  for (const one of everyRecipeIn(recipe, recipes) ?? []) {
    const { status, foods } = allergenInRecipe(one, allergen);
    if (status === 'unchecked') check.push(...foods);
    if (status !== 'contains') continue;
    const way = wayIn(one, allergen);
    if (!way || way.gaps.length > 0) return undefined;
    ways.push(way);
    check.push(...way.check);
  }
  return ways.length > 0 ? { ways, check: [...new Set(check)] } : undefined;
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

/** Everything the footnote says to do, a sentence at a time. */
export const sayWay = ({ swaps, notes }: Pick<Way, 'swaps' | 'notes'>): string[] => [
  ...swaps.map(saySwap),
  ...notes,
];
