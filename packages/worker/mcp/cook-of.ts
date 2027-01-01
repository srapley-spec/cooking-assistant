import { cookedMeal } from '../cooks/meal.ts';
import { latestCook } from '../store/cooks.ts';
import type { Caller } from './answer.ts';

/** The cook a change to a recipe came out of, if that recipe was in it. */
export async function cookOf({ env }: Caller, recipe: string): Promise<string | undefined> {
  const cook = await latestCook(env);
  if (!cook) return undefined;
  return (await cookedMeal(env, cook.id)).recipeIds.includes(recipe) ? cook.id : undefined;
}
