/** Who has each recipe at this meal: everyone, or only as many as its split choices count. */
import { lookup } from '../lookup.ts';
import type { Recipe, RecipeMap } from '../types.ts';
import type { Selection } from './choose.ts';
import { asWritten, type ResolvedRecipe } from './resolve.ts';
import { portionsMade } from './portions.ts';

/** How many people the recipe's split choices count, or `undefined` if it has none. */
export function countedIn(recipe: Recipe, selection: Selection): number | undefined {
  const totals = (recipe.choices ?? [])
    .filter(({ split }) => split)
    .map(({ id }) =>
      Object.values(lookup(selection, id) ?? {}).reduce((sum, count) => sum + count, 0),
    );
  return totals.length === 0 ? undefined : Math.max(...totals);
}

/** A recipe with its parts, how many people have it, and how much of it is made. */
export interface ServedRecipe extends ResolvedRecipe {
  headCount: number;
  /** Portions: one for each person, or for a part, what the dish it is in is made for. */
  wanted: number;
  makes: number;
  parts: ServedRecipe[];
}

export interface Serving {
  selections: Readonly<Record<string, Selection>>;
  written: RecipeMap;
}

/**
 * A part is for the people having the dish, or fewer, and is made for as many as the dish is: a
 * cake for ten needs icing for ten, whoever is eating. What nobody has is left out.
 */
export function serveTo(
  resolved: ResolvedRecipe,
  serving: Serving,
  people: { headCount: number; wanted: number },
): ServedRecipe[] {
  const { recipe } = resolved;
  const { selections, written } = serving;
  const counted = countedIn(recipe, lookup(selections, recipe.id) ?? {}) ?? people.headCount;
  const headCount = Math.min(people.headCount, counted);
  if (headCount === 0) return [];
  const wanted = (people.wanted * headCount) / people.headCount;
  const makes = portionsMade(asWritten(recipe, written), resolved, wanted);
  const parts = resolved.parts.flatMap((part) =>
    serveTo(part, serving, { headCount, wanted: makes }),
  );
  return [{ ...resolved, headCount, wanted, makes, parts }];
}
