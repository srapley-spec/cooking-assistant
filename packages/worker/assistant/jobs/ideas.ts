/** Suggests what to cook, and carries on from what was said before. It writes no recipe. */
import type { MealIdea, Problem, Recipe } from '@cooking-assistant/core';
import * as z from 'zod';
import config from '../../config/assistant.json';
import { library, type Library } from '../../data/library.ts';
import { askModel } from '../ask.ts';
import {
  brokenNeeds,
  howMany,
  whoIsEating,
  withParts,
  type Discussed,
  type Eating,
} from '../eating.ts';
import { needsWithoutNames } from '../facts.ts';
import type { Job } from '../job.ts';
import { recipeNames } from '../new-recipes.ts';
import { NOBODY, pseudonyms } from '../pseudonyms.ts';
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

/** An idea as the recipe it might become, so that needs are checked in one way everywhere. */
const asRecipe = ({ name, uses, contains, diet }: Suggestion): Recipe => ({
  ...{ v: 1, id: name, name, source: { title: name }, serves: 1, contains, diet },
  ingredients: [name, ...uses].map((item, index) => ({ id: `${index}`, item })),
  steps: [],
});

function problemsWith(idea: Suggestion, { recipes }: Library, eating: Eating): Problem[] {
  if (idea.recipe === undefined) return brokenNeeds([asRecipe(idea)], eating);
  return Object.hasOwn(recipes, idea.recipe)
    ? brokenNeeds(withParts(idea.recipe, recipes), eating)
    : [{ path: 'recipe', message: 'is not in existingRecipes. Leave it out for a new dish' }];
}

/** What the person sees. A recipe there is already goes by its own name. */
const asIdea = (
  { name, about, minutes, uses, recipe }: Suggestion,
  { recipes }: Library,
): MealIdea => ({
  ...{ name: (recipe && recipes[recipe]?.name) ?? name, about, minutes, uses },
  ...(recipe !== undefined && { recipe }),
});

const NO_TEMPERATURES = {
  path: '',
  message: 'gives a temperature. Say nothing about temperatures until there is a recipe',
};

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
      existingRecipes: recipeNames(books),
    },
    shape: answerShape,
    judge(given) {
      const errors = [
        ...given.ideas.flatMap((idea) => problemsWith(idea, books, eating)),
        ...repeatedIn(given),
        ...(namesTemperature(JSON.stringify(given)) ? [NO_TEMPERATURES] : []),
      ];
      if (errors.length > 0) return { ok: false, errors };
      return {
        ok: true,
        value: { answer: given.answer, ideas: given.ideas.map((idea) => asIdea(idea, books)) },
      };
    },
  });
};
