/** What to look at before accepting a change to a recipe, worked out here and not by the assistant. */
import {
  checksSafety,
  usedIn,
  valueAt,
  type Ingredient,
  type Recipe,
  type RecipeMap,
} from '@cooking-assistant/core';
import type { Change, RecipeChange, ValueChange } from './types.ts';

const inWords = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/** Dishes that have this recipe as a part, besides the one it was asked for on. */
function otherDishes({ recipe, askedOf }: RecipeChange, recipes: RecipeMap): string[] {
  const dishes = usedIn({ recipes, menus: {} })[recipe]?.recipes ?? [];
  const names = dishes.filter((id) => id !== askedOf).flatMap((id) => recipes[id]?.name ?? []);
  return names.length > 0
    ? [`It is part of ${inWords.format(names)}, so it changes there too.`]
    : [];
}

/** What the ingredient at this path would be, if the change makes it something else. */
function newFood({ path, value }: ValueChange, recipe: Recipe): string | undefined {
  const [list, id, field] = path.split('/');
  if (list !== 'ingredients' || id === undefined) return undefined;
  const after = field === undefined ? (value as Ingredient | null)?.item : value;
  const isItem = field === undefined || field === 'item';
  const before = valueAt(recipe, `ingredients/${id}/item`);
  return isItem && typeof after === 'string' && after !== before ? after : undefined;
}

/** A temperature is right for the food it was written for, and stays when the food is swapped. */
function temperatureChecks(change: ValueChange, recipe: Recipe | undefined): string[] {
  if (!recipe?.steps.some((step) => checksSafety(step) || step.sears?.length)) return [];
  const food = newFood(change, recipe);
  return food === undefined
    ? []
    : [
        `The temperature checks in this recipe stay as they are. If ${food} takes the place of meat, fish or eggs, make sure they are right for it.`,
      ];
}

export function cautionsFor(change: Change, recipes: RecipeMap): string[] {
  if (change.kind !== 'recipe') return [];
  return [...otherDishes(change, recipes), ...temperatureChecks(change, recipes[change.recipe])];
}
