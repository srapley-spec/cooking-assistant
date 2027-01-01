/** Who has each recipe at this meal: everyone, or only as many as its split choices count. */
import { lookup } from '../lookup.ts';
import type { Recipe, RecipeMap } from '../types.ts';
import type { Selection } from './choose.ts';
import { asWritten, type ResolvedRecipe } from './resolve.ts';
import { portionsAsked, type HowMuch } from './how-much.ts';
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
  /** What would be made if nobody had said how much. */
  usual: number;
  /** What a person said about how much to make. Only a dish is asked about, not its parts. */
  asked?: HowMuch | undefined;
  parts: ServedRecipe[];
}

interface People {
  headCount: number;
  wanted: number;
  asked?: HowMuch | undefined;
  /** What the amounts of the dish this is in were multiplied by, because a person asked. */
  size?: number;
}

export interface Serving {
  selections: Readonly<Record<string, Selection>>;
  written: RecipeMap;
}

/**
 * A part is for the people having the dish, or fewer, and is made for as many as the dish is: a
 * cake for ten needs icing for ten, whoever is eating. If a person asks for half the cake, each part
 * is half of what it would have been. What nobody has is left out.
 */
export function serveTo(
  resolved: ResolvedRecipe,
  serving: Serving,
  people: People,
): ServedRecipe[] {
  const { recipe } = resolved;
  const { selections, written } = serving;
  const counted = countedIn(recipe, lookup(selections, recipe.id) ?? {}) ?? people.headCount;
  const headCount = Math.min(people.headCount, counted);
  if (headCount === 0) return [];
  const wanted = (people.wanted * headCount) / people.headCount;
  const { asked, size = 1 } = people;
  const usual = portionsMade(asWritten(recipe, written), resolved, wanted / size) * size;
  const wish = portionsAsked(recipe, asked, wanted);
  const makes = wish ?? usual;
  const partSize = wish === undefined ? size : wish / recipe.serves;
  const parts = resolved.parts.flatMap((part) =>
    serveTo(part, serving, { headCount, wanted: makes, size: partSize }),
  );
  return [{ ...resolved, headCount, wanted, makes, usual, asked, parts }];
}
