/** Makes up a recipe nobody has cooked, as a draft for a person to check. */
import {
  howMuchProblems,
  MADE_UP,
  type DraftContent,
  type DraftFlag,
  type HowMuchWanted,
  type Problem,
  type Recipe,
  type RecipeMap,
} from '@cooking-assistant/core';
import * as z from 'zod';
import { library } from '../../data/library.ts';
import { addDraft } from '../../store/drafts.ts';
import { askModel } from '../ask.ts';
import { cupboardAtHome } from '../cupboard.ts';
import { equipmentAtHome, needsWithoutNames } from '../facts.ts';
import { brokenNeeds, howMany, whoIsEating, withParts, type Discussed } from '../eating.ts';
import type { Job } from '../job.ts';
import { kitchenGaps } from '../kitchen-fit.ts';
import { namesSomebody } from '../names-somebody.ts';
import {
  formatFacts,
  judgeNewRecipes,
  newRecipes,
  today,
  withPaths,
  type ReadRecipes,
} from '../new-recipes.ts';
import { pastMeals } from '../past-meals.ts';
import { NOBODY, pseudonyms } from '../pseudonyms.ts';
import { howMuchFacts } from '../wanted-size.ts';
import { tastesOf, uncountedChoices } from '../tastes.ts';
import { onlyTheseChecked, uncheckedFoods, writtenTemperatureFlags } from '../temperatures.ts';

const answerShape = newRecipes.extend({ foodsUsed: z.array(z.string()) });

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
function everythingIn({ recipe, parts }: DraftContent, known: RecipeMap): Recipe[] {
  const added = Object.fromEntries([recipe, ...parts].map((one) => [one.id, one]));
  // An answer with a part that cannot be found was refused before this.
  const found = withParts(recipe.id, { ...known, ...added }) ?? [recipe];
  return [...new Set([...found, ...parts])];
}

/** Said on the draft, which is private, and never in the recipe, which is not. */
function leftOut({ mustAvoid, mustSuit }: ReturnType<typeof needsWithoutNames>): DraftFlag[] {
  const wanted = [...mustAvoid.map((term) => `no ${term}`), ...mustSuit];
  if (wanted.length === 0) return [];
  const text = `Made to be: ${wanted.join(', ')}. Only the words of the recipe were checked, so check the packets too.`;
  return [{ path: 'name', text }];
}

interface Asked extends Discussed {
  /** An older copy of the site does not ask. */
  howMuch?: HowMuchWanted | undefined;
}

export const invent: Job<Asked> = async (input) => {
  const { env, model, text, context } = input;
  const books = await library(env);
  const eating = await whoIsEating(env, context.coming);
  const { household, coming } = eating;
  const needs = needsWithoutNames(household, coming);
  const { hide, repeatedIn } = pseudonyms(household ?? NOBODY);
  const home = await equipmentAtHome(env);
  const tastes = tastesOf(eating, books.recipes, hide);
  const size = howMuchFacts(context.howMuch, hide);
  const draft = await askModel(env, model, {
    job: 'invent',
    text: hide(text),
    said: context.said?.map((one) => ({ ...one, text: hide(one.text) })),
    facts: {
      ...formatFacts(books),
      ...needs,
      eating: howMany(eating),
      ...size,
      tastes,
      ...(await pastMeals(env, books, hide)),
      foods: books.foodSafety?.foods ?? {},
      ...home,
      ...(await cupboardAtHome(env, eating)),
    },
    shape: answerShape,
    judge({ foodsUsed, ...answer }) {
      const judged = judgeNewRecipes(answer, books, asMadeUp);
      if (!judged.ok) return judged;
      const read: ReadRecipes = judged.value;
      const recipes = everythingIn(read, books.recipes);
      const errors = [
        ...ownLimits(read),
        ...uncountedChoices(read, tastes),
        ...repeatedIn(read),
        ...brokenNeeds(recipes, eating),
        // The fixed example is the same whatever was asked for.
        ...(size.howMuch && !model.isExample ? howMuchProblems(read.recipe, size.howMuch) : []),
      ];
      if (errors.length > 0) return { ok: false, errors };
      const gaps = kitchenGaps(read, home);
      const flags = [
        ...leftOut(needs),
        ...read.flags,
        ...onlyTheseChecked(recipes, books.foodSafety),
        ...uncheckedFoods(foodsUsed, recipes, books.foodSafety),
        ...withPaths(read).flatMap(({ at, recipe }) => writtenTemperatureFlags(recipe, at)),
        ...namesSomebody(read, household),
        ...gaps.flags,
      ];
      return { ok: true, value: { ...read, flags }, better: gaps.better };
    },
  });
  const source = { text, images: [] };
  const kept = { ...draft, source, howMuch: context.howMuch, isExample: model.isExample };
  return { draft: { id: await addDraft(env, kept) } };
};
