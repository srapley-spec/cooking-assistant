/**
 * What is checked of a recipe nobody has cooked, whoever wrote it: the assistant in the app, or one
 * that a person talks to somewhere else.
 */
import {
  howMuchProblems,
  MADE_UP,
  under,
  type DraftContent,
  type HowMuchWanted,
  type Problem,
  type Recipe,
  type RecipeMap,
} from '@cooking-assistant/core';
import * as z from 'zod';
import type { Library } from '../data/library.ts';
import type { Judged } from './ask.ts';
import { withParts, type Eating } from './eating.ts';
import type { equipmentAtHome } from './facts.ts';
import { kitchenGaps } from './kitchen-fit.ts';
import { namesSomebody } from './names-somebody.ts';
import { judgeNewRecipes, newRecipes, today, withPaths, type ReadRecipes } from './new-recipes.ts';
import { NOBODY, pseudonyms } from './pseudonyms.ts';
import { uncountedChoices, type Taste } from './tastes.ts';
import { onlyTheseChecked, uncheckedFoods, writtenTemperatureFlags } from './temperatures.ts';

export const madeUpRecipes = newRecipes.extend({ foodsUsed: z.array(z.string()) });

const asMadeUp = (said: Partial<Recipe>) => ({
  ...said,
  source: { title: MADE_UP, captured: today() },
  untested: true,
});

/** A limit for safe food comes from the safety table. There is no source here to take one from. */
const ownLimits = (content: DraftContent): Problem[] =>
  withPaths(content).flatMap(({ at, recipe }) =>
    recipe.steps.flatMap(({ probes = [] }, step) =>
      probes.flatMap(({ safeMinimum }, probe) =>
        safeMinimum === undefined
          ? []
          : [
              {
                path: `${at || 'recipe/'}steps/${step}/probes/${probe}/safeMinimum`,
                message: 'leave this out, and say which food it is with food',
              },
            ],
      ),
    ),
  );

/** The new recipe and everything in it, recipes there were already included. */
export function everythingIn({ recipe, parts }: DraftContent, known: RecipeMap): Recipe[] {
  const added = Object.fromEntries([recipe, ...parts].map((one) => [one.id, one]));
  // An answer with a part that cannot be found was refused before this.
  const found = withParts(recipe.id, { ...known, ...added }) ?? [recipe];
  return [...new Set([...found, ...parts])];
}

interface Home {
  books: Library;
  eating: Eating;
  tastes: Taste[];
  kitchen: Awaited<ReturnType<typeof equipmentAtHome>>;
  /** How much they said it should make, if they were asked. */
  howMuch?: HowMuchWanted | undefined;
  /** What else is wrong with it, for whoever wrote it to put right. */
  wrongIn?: (recipes: Recipe[]) => Problem[];
}

/** The draft with everything a person should check, or all that is wrong with it. */
export function judgeMadeUp(
  { foodsUsed, ...answer }: z.infer<typeof madeUpRecipes>,
  { books, eating, tastes, kitchen, howMuch, wrongIn = () => [] }: Home,
): Judged<ReadRecipes> {
  const judged = judgeNewRecipes(answer, books, asMadeUp);
  if (!judged.ok) return judged;
  const read = judged.value;
  const recipes = everythingIn(read, books.recipes);
  const errors = [
    ...ownLimits(read),
    ...uncountedChoices(read, tastes),
    ...pseudonyms(eating.household ?? NOBODY).repeatedIn(read),
    ...(howMuch ? under('recipe', howMuchProblems(read.recipe, howMuch)) : []),
    ...wrongIn(recipes),
  ];
  if (errors.length > 0) return { ok: false, errors };
  const gaps = kitchenGaps(read, kitchen);
  const flags = [
    ...read.flags,
    ...onlyTheseChecked(recipes, books.foodSafety),
    ...uncheckedFoods(foodsUsed, recipes, books.foodSafety),
    ...withPaths(read).flatMap(({ at, recipe }) => writtenTemperatureFlags(recipe, at)),
    ...namesSomebody(read, eating.household),
    ...gaps.flags,
  ];
  return { ok: true, value: { ...read, flags }, better: gaps.better };
}
