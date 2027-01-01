/**
 * What lets a chat change a recipe: finding it, seeing what there is to cook with, and sending the
 * changes back as one set. A saved recipe stays as it is until a person accepts them in the app.
 */
import { browse } from '@cooking-assistant/core';
import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';
import { ApiError } from '../api/api-error.ts';
import config from '../config/assistant.json';
import { keepCopyFresh } from '../data/copy.ts';
import { copiedCupboard } from '../data/cupboard.ts';
import { library } from '../data/library.ts';
import { freezerContents } from '../meals/frozen.ts';
import { judgeTogether, suggestInstead } from '../proposals/recipe-changes.ts';
import { showProposals } from '../proposals/show.ts';
import { listDrafts } from '../store/drafts.ts';
import { getHousehold } from '../store/household.ts';
import { CHANGES, offer, READS, say, type Caller } from './answer.ts';
import { HOW_TO_CHANGE, pageAt, recipeChanges, recipeId } from './change-shape.ts';
import { describeFood, describeFound, describeSet } from './describe.ts';
import { peopleAtHome, refuseNames } from './people.ts';

function offerChanges(server: McpServer, { env }: Caller) {
  offer(server, 'change_recipe', {
    title: 'Change a saved recipe',
    description:
      'Sends every change to one saved recipe back to the app as one set, such as swapping an ' +
      'ingredient. Read it with get_recipe first, and send the set once the person is happy with ' +
      'it. They then say yes in the app: until then the recipe is as it was. A new set takes the ' +
      'place of the last one for that recipe that is still waiting, so always send the whole set. ' +
      HOW_TO_CHANGE,
    inputSchema: z.object({
      recipe: recipeId.describe('The id of the recipe being talked about.'),
      changes: recipeChanges.max(config.maxProposals),
    }),
    annotations: CHANGES,
    async run({ recipe, changes }) {
      await refuseNames(
        env,
        changes.map(({ value }) => value),
      );
      const judged = judgeTogether(changes, {
        ...{ recipe, books: await library(env) },
        origin: { from: 'voice' },
      });
      if (!judged.ok) {
        const message = 'None of these was sent. Put right and send all.';
        throw new ApiError('invalid', message, judged.errors);
      }
      const stored = await suggestInstead(env, recipe, judged.value);
      const proposals = await showProposals(env, stored);
      const page = pageAt(env, '/change/', { recipe });
      return say(describeSet(proposals, page), { proposals, page });
    },
  });
}

export function offerRecipeTools(server: McpServer, caller: Caller) {
  const { env } = caller;
  offer(server, 'find_recipes', {
    title: 'Find a recipe',
    description:
      'The saved recipes, each with its id, name and ingredients. `text` keeps those whose name, ' +
      'ingredients or source mention it. Leave it out for all of them. `drafts` are the recipes ' +
      'nobody has saved yet, always all of them: use get_draft and change_draft for those.',
    inputSchema: z.object({ text: z.string().max(200).optional() }),
    annotations: READS,
    async run({ text }) {
      const recipes = browse(await library(env), { text }).recipes.map(
        ({ id, name, ingredients }) => ({
          ...{ id, name },
          ingredients: ingredients.map(({ item }) => item),
        }),
      );
      const drafts = (await listDrafts(env)).map(({ id, summary, example }) => ({
        ...{ id, name: summary },
        ...(example && { example }),
      }));
      return say(describeFound(recipes, drafts), { recipes, drafts });
    },
  });
  offer(server, 'get_food_at_home', {
    title: 'See what food there is, and who cannot have what',
    description:
      'What was seen in the cupboard, and what is in the freezer. The cupboard is as it was on ' +
      '`checkedOn`, so ask whether something is still there before relying on it. Anything ' +
      '`unconfirmed`, `unsure` or under `gaps` may not be what it says. Fresh food is ' +
      'not listed, so ask. `people` is who there is and what each cannot have. `usuallyEats` ' +
      'are at every meal unless somebody says otherwise. Never say that food is safe for ' +
      'somebody: the packet does. Keep who it is for out of a recipe, because recipes are public.',
    inputSchema: z.object({}),
    annotations: READS,
    async run() {
      await keepCopyFresh(env);
      const [cupboard, { things: freezer }, { household }] = await Promise.all([
        copiedCupboard(env),
        freezerContents(env),
        getHousehold(env),
      ]);
      const people = peopleAtHome(household);
      return say(describeFood(cupboard, freezer, people), { cupboard, freezer, people });
    },
  });
  offerChanges(server, caller);
}
