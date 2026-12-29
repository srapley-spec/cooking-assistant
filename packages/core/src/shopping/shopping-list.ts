import { plain } from '../library/text.ts';
import { planIngredients, type PlannedIngredient } from '../meal/ingredients.ts';
import type { MealOptions } from '../meal/meal.ts';
import type { Failed } from '../problem.ts';
import type { Plan, RecipeMap } from '../types.ts';
import { different, merge, type Merged, type Wanted } from './merge.ts';

export interface ShoppingLine extends Merged {
  /** The same each time the plan is rebuilt, so that an unticked line stays unticked. */
  id: string;
  /** The recipes that need it, and the dishes those are for. */
  recipeIds: string[];
  dishIds: string[];
}

export type ShoppingResult = { ok: true; lines: ShoppingLine[] } | Failed;

const words = (text: string) => plain(text).match(/[\p{L}\p{N}]+/gu) ?? [];

/** The item, then its unit, or `some` when it has no number. Different units stay apart. */
function lineId({ item, quantity, unit }: PlannedIngredient): string {
  const measure = quantity === undefined ? 'some' : (unit ?? 'count');
  return [...words(item), ...words(measure)].join('-');
}

const toWanted = ({ amount, optional = false, ...ingredient }: PlannedIngredient): Wanted => ({
  ...ingredient,
  optional,
  amounts: amount === undefined ? [] : [amount],
});

function toLine(id: string, wanted: [PlannedIngredient, ...PlannedIngredient[]]): ShoppingLine {
  const [first, ...others] = wanted;
  return {
    id,
    ...merge([toWanted(first), ...others.map(toWanted)]),
    recipeIds: different(wanted.map(({ recipeId }) => recipeId)),
    dishIds: different(wanted.map(({ dishId }) => dishId)),
  };
}

/**
 * One list for the whole plan: the same item in the same unit is one line, in the order the
 * dishes first ask for it. Adaptations, choices and head counts are already in it.
 */
export function shoppingList(
  plan: Plan,
  recipes: RecipeMap,
  options: MealOptions = {},
): ShoppingResult {
  const needed = planIngredients(plan, recipes, options);
  if (!needed.ok) return needed;
  const byId = new Map<string, [PlannedIngredient, ...PlannedIngredient[]]>();
  for (const ingredient of needed.ingredients) {
    const id = lineId(ingredient);
    const line = byId.get(id);
    if (line) line.push(ingredient);
    else byId.set(id, [ingredient]);
  }
  return { ok: true, lines: [...byId].map(([id, wanted]) => toLine(id, wanted)) };
}
