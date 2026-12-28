/** Who has each recipe at this meal: everyone, or only as many as its split choices count. */
import { lookup } from '../lookup.ts';
import type { Recipe } from '../types.ts';
import type { Selection } from './choose.ts';
import type { ResolvedRecipe } from './resolve.ts';

/** How many people the recipe's split choices count, or `undefined` if it has none. */
export function countedIn(recipe: Recipe, selection: Selection): number | undefined {
  const totals = (recipe.choices ?? [])
    .filter(({ split }) => split)
    .map(({ id }) =>
      Object.values(lookup(selection, id) ?? {}).reduce((sum, count) => sum + count, 0),
    );
  return totals.length === 0 ? undefined : Math.max(...totals);
}

/** A recipe with its parts, and how many people have it. */
export interface ServedRecipe extends ResolvedRecipe {
  headCount: number;
  parts: ServedRecipe[];
}

/** A part is for the people having the dish, or fewer. What nobody has is left out. */
export function serveTo(
  resolved: ResolvedRecipe,
  selections: Readonly<Record<string, Selection>>,
  headCount: number,
): ServedRecipe[] {
  const { recipe } = resolved;
  const counted = countedIn(recipe, lookup(selections, recipe.id) ?? {}) ?? headCount;
  const eating = Math.min(headCount, counted);
  if (eating === 0) return [];
  const parts = resolved.parts.flatMap((part) => serveTo(part, selections, eating));
  return [{ ...resolved, headCount: eating, parts }];
}
