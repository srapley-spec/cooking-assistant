import { plain } from '../library/text.ts';
import { planIngredients, type PlannedIngredient } from '../meal/ingredients.ts';
import type { MealOptions } from '../meal/meal.ts';
import type { Failed } from '../problem.ts';
import type { Plan, RecipeMap } from '../types.ts';
import { writeAmount } from './quantity.ts';

export interface ShoppingLine {
  /** The same each time the plan is rebuilt, so that an unticked line stays unticked. */
  id: string;
  /** What to buy, ready to show or to send to a list. */
  text: string;
  item: string;
  /** Missing when no recipe gives a number. */
  quantity?: number;
  unit?: string;
  /** What the recipes say when it is not a number: to taste, enough to cover. */
  amounts: string[];
  /** The pack a recipe says it is sold in. */
  pack?: string;
  /** Every recipe that wants it can do without it. */
  optional: boolean;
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

const different = <T>(values: readonly (T | undefined)[]): T[] => [
  ...new Set(values.filter((value) => value !== undefined)),
];

function toLine(id: string, wanted: [PlannedIngredient, ...PlannedIngredient[]]): ShoppingLine {
  const [{ item, unit }] = wanted;
  const quantities = different(wanted.map(({ quantity }) => quantity)).length > 0;
  const quantity = wanted.reduce((sum, line) => sum + (line.quantity ?? 0), 0);
  const [pack] = different(wanted.map((line) => line.pack));
  const amounts = different(wanted.map(({ amount }) => amount));
  const measured = quantities ? { quantity, ...(unit === undefined ? {} : { unit }) } : {};
  return {
    id,
    text: writeAmount({ item, amounts, ...measured }),
    item,
    ...measured,
    amounts,
    ...(pack === undefined ? {} : { pack }),
    optional: wanted.every(({ optional }) => optional === true),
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
