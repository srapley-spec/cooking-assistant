/**
 * Asks an assistant to write a recipe for one kind of meal, as the app does, and says what is wrong
 * with what came back: how it is written, and how it cooks in a simulated cook. The model is
 * handed in, so the checks can use a stand-in and the real run the real one.
 */
import { env } from 'cloudflare:workers';
import { followProblems, type Kitchen, type Recipe } from '@cooking-assistant/core';
import asked from '../../../../tests/real-assistant/asks.json';
import type { Model } from '../../assistant/model.ts';
import { runJob } from '../../assistant/run.ts';
import homeKitchen from '../../config/home-kitchen.json';
import { getDraft } from '../../store/drafts.ts';
import { freshStore } from '../app.ts';
import { fakeGitHub, inventedFiles } from '../github.ts';
import { inWords, newFailures } from '../simulate/known.ts';
import { meals } from '../simulate/meals.ts';
import { cookThrough } from '../simulate/pretend-cook.ts';

export interface Ask {
  /** The meal in tests/simulate/meals.json that the recipe is cooked as. */
  meal: string;
  text: string;
}
export const asks: Ask[] = asked.asks;

const kitchen = homeKitchen as unknown as Kitchen;

/** The recipe an assistant wrote, with the recipes for its parts. */
async function written({ text }: Ask, model: Model): Promise<Recipe[]> {
  await fakeGitHub(inventedFiles());
  await freshStore();
  const { draft } = await runJob(env, model, { job: 'invent', text, context: {} }, 'checks');
  const kept = draft ? await getDraft(env, draft.id) : null;
  if (!kept) throw new Error('The assistant answered, and no draft was kept.');
  return [kept.recipe, ...kept.parts];
}

const guesses = (recipes: Recipe[]): string[] =>
  recipes.flatMap((recipe) =>
    followProblems(recipe, kitchen).map(
      ({ rule, path, message }) => `${rule}: ${recipe.id} ${path}: ${message}`,
    ),
  );

/** Everything wrong with the recipe written for this ask, one sentence each. */
export async function askAndJudge(ask: Ask, model: Model): Promise<string[]> {
  const meal = meals.find(({ id }) => id === ask.meal);
  if (!meal) throw new Error(`No simulated meal is called ${ask.meal}`);
  const recipes = await written(ask, model);
  const [dish] = recipes;
  if (!dish) return ['No recipe came back.'];
  const transcript = await cookThrough({ ...meal, dishes: [dish.id] }, recipes);
  return [...guesses(recipes), ...newFailures(transcript).map(inWords)];
}
