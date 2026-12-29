/** What to look at before accepting a change to a recipe, worked out here and not by the assistant. */
import {
  adaptRecipes,
  checksSafety,
  usedIn,
  type Recipe,
  type RecipeMap,
} from '@cooking-assistant/core';
import type { Change, RecipeChange, ValueChange } from './types.ts';

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' });
const inWords = (words: string[]) => list.format(words);

const dishesWith = (id: string, recipes: RecipeMap): string[] =>
  usedIn({ recipes, menus: {} })[id]?.recipes ?? [];

/** Dishes that have this recipe as a part, besides the one it was asked for on. */
function otherDishes({ recipe, askedOf }: RecipeChange, recipes: RecipeMap): string[] {
  const dishes = dishesWith(recipe, recipes).filter((id) => id !== askedOf);
  const names = dishes.flatMap((id) => recipes[id]?.name ?? []);
  return names.length > 0 ? [`It is part of ${inWords(names)}, so it changes there too.`] : [];
}

/** The recipe, then every dish it is inside, however deep: what goes into one goes into all. */
function withEveryDish(id: string, recipes: RecipeMap): Recipe[] {
  const found = new Set([id]);
  for (const one of found) dishesWith(one, recipes).forEach((dish) => found.add(dish));
  return [...found].flatMap((one) => recipes[one] ?? []);
}

const foodsIn = ({ ingredients, parts = [] }: Recipe, recipes: RecipeMap): string[] => [
  ...ingredients.map(({ item }) => item),
  ...parts.map(({ recipe }) => recipes[recipe]?.name ?? recipe),
];

/** Every food in the recipe after the change that was not in it before, wherever it was put in. */
function newFoods({ recipe: id, path, value }: ValueChange, recipes: RecipeMap): string[] {
  const { recipes: adapted } = adaptRecipes(recipes, [{ recipe: id, path, value, reason: '' }]);
  const [before, after] = [recipes[id], adapted[id]];
  if (!before || !after) return [];
  const known = foodsIn(before, recipes);
  return foodsIn(after, recipes).filter((food) => !known.includes(food));
}

/** Whether somebody can eat it is judged from these lists, and a new food can make them untrue. */
function declarations({ name, diet = [], contains }: Recipe, foods: string): string[] {
  const says = [
    ...(diet.length > 0 ? [`it suits ${inWords(diet)}`] : []),
    ...(contains ? [`it contains ${inWords(contains) || 'nothing to look out for'}`] : []),
  ];
  return says.length > 0
    ? [`${name} says ${inWords(says)}. Check that is still true with ${foods}.`]
    : [];
}

const isChecked = ({ steps }: Recipe) =>
  steps.some((step) => checksSafety(step) || step.sears?.length);

/** A temperature is right for the food it was written for, and stays when the food is swapped. */
const temperatures = (recipe: Recipe | undefined, foods: string): string =>
  recipe && isChecked(recipe)
    ? `The temperature checks in this recipe stay as they are. If ${foods} takes the place of meat, fish or eggs, make sure they are right for it.`
    : `Nothing in this recipe checks a temperature. If this puts in meat, fish or eggs (${foods}), you have to check yourself that it is cooked through.`;

export function cautionsFor(change: Change, recipes: RecipeMap): string[] {
  if (change.kind !== 'recipe' && change.kind !== 'meal') return [];
  const dishes = change.kind === 'recipe' ? otherDishes(change, recipes) : [];
  const added = newFoods(change, recipes);
  if (added.length === 0) return dishes;
  const foods = inWords(added);
  const declared = withEveryDish(change.recipe, recipes).flatMap((recipe) =>
    declarations(recipe, foods),
  );
  return [...dishes, ...declared, temperatures(recipes[change.recipe], foods)];
}
