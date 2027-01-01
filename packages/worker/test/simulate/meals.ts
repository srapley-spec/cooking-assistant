/** The invented meals a simulated cook goes through, and the invented recipes they are made of. */
import type { Recipe } from '@cooking-assistant/core';
import list from '../../../../tests/simulate/meals.json';

export interface Meal {
  id: string;
  /** The kind of meal it stands for, which decides what is asked of it. */
  kind: string;
  says: string;
  dishes: string[];
  eating: number;
  eatAfterMinutes: number;
  /** How many people are cooking. */
  cooking: number;
  /** How long the pretend cook takes over a step done by hand, as a multiple of what the recipe allows. */
  pace: number;
  /** How long food takes to reach its temperature, as a multiple of what was planned. Default 1. */
  ovenSpeed?: number;
  /** A timer of their own that the pretend cook adds, and the minute of the cook they add it in. */
  addsTimer?: { atMinute: number; text: string; minutes: number };
  /** Steps the pretend cook skips when they come to them, until the app says that is a problem. */
  skips?: string[];
}

/**
 * Meals and recipes somebody has put in tests/simulate/local/ on their own computer, to cook a
 * real recipe through the same simulation. The folder is never committed, so there are none in
 * the checks (tests/simulate/README.md).
 */
const localMeals = import.meta.glob<{ meals: Meal[] }>(
  '../../../../tests/simulate/local/meals.json',
  { import: 'default', eager: true },
);

export const STARTS_AT = list.startsAt;
export const meals: Meal[] = [
  ...list.meals,
  ...Object.values(localMeals).flatMap((local) => local.meals),
];

const files = import.meta.glob<string>('../../../../tests/simulate/{recipes,local/*}/*.json', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** The invented recipes, and anything in the local folder, laid out as the data repository is. */
export const dataFiles: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, text]) => [path.split('/').slice(-2).join('/'), text]),
);

export const recipes: Recipe[] = Object.entries(dataFiles)
  .filter(([path]) => path.startsWith('recipes/'))
  .map(([, text]) => JSON.parse(text) as Recipe);

export const recipesOf = ({ dishes }: Meal): Recipe[] =>
  recipes.filter(({ id }) => dishes.includes(id));
