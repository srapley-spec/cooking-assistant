/** Suggests what to cook, and carries on from what was said before. It writes no recipe. */
import { answerInWords, type MealIdea, type Problem, type Recipe } from '@cooking-assistant/core';
import * as z from 'zod';
import config from '../../config/assistant.json';
import { library, type Library } from '../../data/library.ts';
import { askModel } from '../ask.ts';
import { cupboardAtHome } from '../cupboard.ts';
import {
  brokenNeeds,
  howMany,
  whoIsEating,
  withParts,
  type Discussed,
  type Eating,
} from '../eating.ts';
import { equipmentAtHome, needsWithoutNames } from '../facts.ts';
import type { Job } from '../job.ts';
import { recipeNames } from '../new-recipes.ts';
import { pastMeals } from '../past-meals.ts';
import { NOBODY, pseudonyms } from '../pseudonyms.ts';
import { tastesOf } from '../tastes.ts';
import { namesTemperature } from '../temperatures.ts';

const words = z.string().trim().min(1);
const suggestion = z.object({
  name: words,
  about: words,
  minutes: z.number().int().positive(),
  uses: z.array(words).min(1),
  contains: z.array(z.string()),
  diet: z.array(z.string()),
  recipe: z.string().optional(),
});
type Suggestion = z.infer<typeof suggestion>;
const answerShape = z.object({
  answer: words,
  ideas: z.array(suggestion).max(config.maxIdeas),
});

/**
 * An idea as the recipe it might become, so that needs are checked in one way everywhere. What it
 * contains and suits is what the recipe there is already says, if it is one.
 */
const asRecipe = (
  { name, about, uses, contains, diet }: Suggestion,
  saved: Recipe | undefined,
): Recipe => ({
  ...(saved ?? { v: 1, id: name, name, source: { title: name }, serves: 1, contains, diet }),
  ingredients: [name, about, ...uses].map((item, index) => ({ id: `${index}`, item })),
  steps: [],
});

const refused = (message: string): Problem[] => [{ path: 'recipe', message }];

/** A recipe there is already is held to its own record, whatever the idea says of it. */
function problemsWithSaved(id: string, { recipes }: Library, eating: Eating): Problem[] {
  if (!Object.hasOwn(recipes, id)) {
    return refused('is not in existingRecipes. Leave it out for a new dish');
  }
  const all = withParts(id, recipes);
  return all
    ? brokenNeeds(all, eating)
    : refused(`${id} has a part that cannot be found. Suggest something else`);
}

const problemsWith = (idea: Suggestion, books: Library, eating: Eating): Problem[] => [
  ...brokenNeeds([asRecipe(idea, books.recipes[idea.recipe ?? ''])], eating),
  ...(idea.recipe === undefined ? [] : problemsWithSaved(idea.recipe, books, eating)),
];

/** What the person sees. A recipe there is already goes by its own name. */
const asIdea = (
  { name, about, minutes, uses, recipe }: Suggestion,
  { recipes }: Library,
): MealIdea => ({
  ...{ name: (recipe && recipes[recipe]?.name) ?? name, about, minutes, uses },
  ...(recipe !== undefined && { recipe }),
});

/** Only what suits them, so that no message is wasted on a recipe that would be refused. */
const offered = (books: Library, eating: Eating) =>
  recipeNames(books).filter(({ id }) => problemsWithSaved(id, books, eating).length === 0);

const NO_TEMPERATURES = {
  path: '',
  message: 'gives a temperature. Say nothing about temperatures until there is a recipe',
};

/** It is sent back with the next message, which would be refused for good if this were too long. */
const isTooLong = ({ answer, ideas: given }: { answer: string; ideas: MealIdea[] }): boolean =>
  answerInWords(answer, given).length > config.maxSaidLength;
const TOO_LONG = { path: '', message: 'is too long. Say it in fewer words' };

export const ideas: Job<Discussed> = async ({ env, model, text, context }) => {
  const books = await library(env);
  const eating = await whoIsEating(env, context.coming);
  const { hide, repeatedIn } = pseudonyms(eating.household ?? NOBODY);
  return askModel(env, model, {
    job: 'ideas',
    text: hide(text),
    said: context.said?.map((one) => ({ ...one, text: hide(one.text) })),
    facts: {
      ...needsWithoutNames(eating.household, eating.coming),
      eating: howMany(eating),
      tastes: tastesOf(eating, books.recipes, hide),
      ...(await pastMeals(env, books, hide)),
      existingRecipes: offered(books, eating),
      ...(await equipmentAtHome(env)),
      ...(await cupboardAtHome(env, eating)),
    },
    shape: answerShape,
    judge(given) {
      const value = {
        answer: given.answer,
        ideas: given.ideas.map((idea) => asIdea(idea, books)),
      };
      const errors = [
        ...given.ideas.flatMap((idea) => problemsWith(idea, books, eating)),
        ...repeatedIn(given),
        ...(namesTemperature(JSON.stringify(given)) ? [NO_TEMPERATURES] : []),
        ...(isTooLong(value) ? [TOO_LONG] : []),
      ];
      return errors.length > 0 ? { ok: false, errors } : { ok: true, value };
    },
  });
};
