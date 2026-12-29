/** Makes up a recipe nobody has cooked, as a draft for a person to check. */
import {
  allergenFor,
  allergenInRecipe,
  eatersOf,
  flatten,
  genericKitchen,
  needsBrokenBy,
  resolveRecipe,
  type Coming,
  type DraftContent,
  type DraftFlag,
  type BrokenNeed,
  type Household,
  type NeedKind,
  type Problem,
  type Recipe,
  type RecipeMap,
} from '@cooking-assistant/core';
import * as z from 'zod';
import { library } from '../../data/library.ts';
import { checkedComing } from '../../meals/plans.ts';
import { addDraft } from '../../store/drafts.ts';
import { getHousehold } from '../../store/household.ts';
import { askModel } from '../ask.ts';
import { needsWithoutNames } from '../facts.ts';
import type { Job } from '../job.ts';
import {
  formatFacts,
  judgeNewRecipes,
  newRecipes,
  today,
  withPaths,
  type ReadRecipes,
} from '../new-recipes.ts';
import { NOBODY, pseudonyms } from '../pseudonyms.ts';
import { onlyTheseChecked, uncheckedFoods, writtenTemperatureFlags } from '../temperatures.ts';

const answerShape = newRecipes.extend({ foodsUsed: z.array(z.string()) });

const SOURCE = 'Made up by Claude';
const NAMES_SOMEBODY =
  'This uses a name that is in People. Saved recipes are public, so take it out if it is about them.';

const asMadeUp = (said: Partial<Recipe>) => ({
  ...said,
  source: { title: SOURCE, captured: today() },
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
  const resolution = resolveRecipe(recipe.id, { ...known, ...added });
  const used = resolution.ok ? flatten(resolution.resolved).map((one) => one.recipe) : [];
  return [...new Set([...used, ...parts])];
}

interface Eating {
  household: Household | null;
  coming: Coming | undefined;
}

const WHY: Readonly<Record<NeedKind, (term: string) => string>> = {
  contains: (term) => `it contains something somebody eating cannot have: ${term}`,
  mentions: (term) =>
    `an ingredient or its note names something somebody eating cannot have: ${term}`,
  unsuitable: (term) => `it has to be ${term}, and to list that in diet`,
  'not-recorded': (term) => `it has to list what it contains and the diets it suits, for: ${term}`,
};

/**
 * Only a person can check for an allergen the app keeps track of, and nobody has seen this yet. So
 * here it is enough that the recipe claims to be free of it. The draft still says "Not checked".
 */
function isLeftToAPerson({ recipeId, kind, term }: BrokenNeed, recipes: Recipe[]): boolean {
  const allergen = allergenFor(term);
  const recipe = recipes.find(({ id }) => id === recipeId);
  if (kind !== 'not-recorded' || !allergen || !recipe) return false;
  return allergenInRecipe(recipe, allergen).isClaimed;
}

function whyRefused({ kind, term }: BrokenNeed): string {
  const allergen = allergenFor(term);
  if (kind !== 'not-recorded' || !allergen) return WHY[kind](term);
  return `it has to be ${allergen.free}, and to list that in diet. A recipe there was already that does not list it cannot be a part`;
}

/** The words go back to the model, so they never say whose need it is. */
function brokenNeeds(recipes: Recipe[], { household, coming }: Eating): Problem[] {
  if (!household) return [];
  return needsBrokenBy(recipes, { household, coming })
    .filter((need) => !isLeftToAPerson(need, recipes))
    .map((need) => ({ path: `recipes/${need.recipeId}`, message: whyRefused(need) }));
}

function namesSomebody(content: DraftContent, household: Household | null): DraftFlag[] {
  const { hide } = pseudonyms(household ?? NOBODY);
  return withPaths(content)
    .map(({ at, recipe }) => ({ at, text: JSON.stringify(recipe) }))
    .filter(({ text }) => hide(text) !== text)
    .map(({ at }) => ({ path: `${at}name`, text: NAMES_SOMEBODY }));
}

/** Said on the draft, which is private, and never in the recipe, which is not. */
function leftOut({ mustAvoid, mustSuit }: ReturnType<typeof needsWithoutNames>): DraftFlag[] {
  const wanted = [...mustAvoid.map((term) => `no ${term}`), ...mustSuit];
  if (wanted.length === 0) return [];
  const text = `Made to be: ${wanted.join(', ')}. Only the words of the recipe were checked, so check the packets too.`;
  return [{ path: 'name', text }];
}

export const invent: Job<{ coming?: Coming | undefined }> = async (input) => {
  const { env, model, text, context } = input;
  const books = await library(env);
  const { household, coming } = context.coming
    ? await checkedComing(env, context.coming)
    : { ...(await getHousehold(env)), coming: undefined };
  const eating = { household, coming };
  const needs = needsWithoutNames(household, coming);
  const draft = await askModel(env, model, {
    job: 'invent',
    text,
    facts: {
      ...formatFacts(books),
      ...needs,
      eating: household && coming ? eatersOf(coming, household).length : undefined,
      foods: books.foodSafety?.foods ?? {},
      equipment: genericKitchen.equipment.map(({ id }) => id),
    },
    shape: answerShape,
    judge({ foodsUsed, ...answer }) {
      const judged = judgeNewRecipes(answer, books, asMadeUp);
      if (!judged.ok) return judged;
      const read: ReadRecipes = judged.value;
      const recipes = everythingIn(read, books.recipes);
      const errors = [...ownLimits(read), ...brokenNeeds(recipes, eating)];
      if (errors.length > 0) return { ok: false, errors };
      const flags = [
        ...leftOut(needs),
        ...read.flags,
        ...onlyTheseChecked(recipes, books.foodSafety),
        ...uncheckedFoods(foodsUsed, recipes, books.foodSafety),
        ...withPaths(read).flatMap(({ at, recipe }) => writtenTemperatureFlags(recipe, at)),
        ...namesSomebody(read, household),
      ];
      return { ok: true, value: { ...read, flags } };
    },
  });
  const source = { text, images: [] };
  return { draft: { id: await addDraft(env, { ...draft, source, isExample: model.isExample }) } };
};
