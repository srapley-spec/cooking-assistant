/**
 * What lets a chat change a recipe: finding it, seeing what there is to cook with, and sending the
 * changes back as one set. A saved recipe stays as it is until a person accepts them in the app.
 */
import { browse } from '@cooking-assistant/core';
import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';
import { ApiError } from '../api/api-error.ts';
import { valueChange } from '../assistant/changes.ts';
import config from '../config/assistant.json';
import { keepCopyFresh } from '../data/copy.ts';
import { copiedCupboard } from '../data/cupboard.ts';
import { library } from '../data/library.ts';
import type { Env } from '../env.ts';
import { freezerContents } from '../meals/frozen.ts';
import { judgeTogether, suggestInstead } from '../proposals/recipe-changes.ts';
import { showProposals } from '../proposals/show.ts';
import { CHANGES, offer, READS, say, type Caller } from './answer.ts';
import { cookOf } from './cook-of.ts';
import { describeFood, describeFound, describeSet } from './describe.ts';

const id = z.string().min(1).max(200);

const change = z.object({
  recipe: valueChange.shape.recipe.describe('The id of the recipe, or of a part of it.'),
  path: valueChange.shape.path.describe(
    'Where in the recipe, as names and ids joined by "/", for example "steps/roast/minutes" or ' +
      '"ingredients/salt". A list whose items have no id is given whole.',
  ),
  value: valueChange.shape.value.describe(
    'The new value, of the same kind as the one in get_recipe. An object with a new id adds an ' +
      'ingredient or a step. Null removes what is there.',
  ),
  reason: valueChange.shape.reason.describe('Why, in one short sentence. Name nobody in it.'),
});

/** Where a person says yes to the set. */
const pageFor = ({ PUBLIC_ORIGIN = '' }: Env, recipe: string): string =>
  `${PUBLIC_ORIGIN}/change/?${new URLSearchParams({ recipe }).toString()}`;

function offerChanges(server: McpServer, caller: Caller) {
  const { env } = caller;
  offer(server, 'change_recipe', {
    title: 'Change a saved recipe',
    description:
      'Sends every change to one saved recipe back to the app as one set, such as swapping an ' +
      'ingredient. Read it with get_recipe first, and send the set once the person is happy with ' +
      'it. They then say yes in the app: until then the recipe is as it was. A new set takes the ' +
      'place of the last one for that recipe that is still waiting, so always send the whole set. ' +
      'When an ingredient changes, change every step, time and name that would then be wrong. ' +
      'To swap an ingredient, put the new one in the place of the old one, under the same id: ' +
      'the steps that use it then still do. Change each place once, keep ids as they are, and ' +
      'add an ingredient before a step that uses it. Add to `contains` what a new ingredient brings in, such as milk. Never change a ' +
      'probe, a safe minimum or searing, and do not swap one meat, fish or egg for another: that ' +
      'needs its own recipe. Recipes are public, so put nothing about a person in one.',
    inputSchema: z.object({
      recipe: id.describe('The id of the recipe being talked about.'),
      changes: z.array(change).min(1).max(config.maxProposals),
    }),
    annotations: CHANGES,
    async run({ recipe, changes: asked }) {
      const judged = judgeTogether(asked, {
        ...{ recipe, books: await library(env), cook: await cookOf(caller, recipe) },
        origin: { from: 'voice' },
      });
      if (!judged.ok) {
        throw new ApiError(
          'invalid',
          'None of these was sent. Put right and send all.',
          judged.errors,
        );
      }
      const stored = await suggestInstead(env, recipe, judged.value);
      const proposals = await showProposals(env, stored);
      const page = pageFor(env, recipe);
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
      'ingredients or source mention it. Leave it out for all of them.',
    inputSchema: z.object({ text: z.string().max(200).optional() }),
    annotations: READS,
    async run({ text }) {
      const recipes = browse(await library(env), { text }).recipes.map(
        ({ id: recipe, name, ingredients }) => ({
          ...{ id: recipe, name },
          ingredients: ingredients.map(({ item }) => item),
        }),
      );
      return say(describeFound(recipes), { recipes });
    },
  });
  offer(server, 'get_food_at_home', {
    title: 'See what food there is',
    description:
      'What was seen in the cupboard, and what is in the freezer. The cupboard is as it was on ' +
      '`checkedOn`, so ask whether something is still there before relying on it. Anything ' +
      '`unconfirmed`, `unsure` or under `gaps` may not be what it says. Nothing here says who can ' +
      'eat it: the packet does. Fresh food is not listed, so ask.',
    inputSchema: z.object({}),
    annotations: READS,
    async run() {
      await keepCopyFresh(env);
      const [cupboard, { things: freezer }] = await Promise.all([
        copiedCupboard(env),
        freezerContents(env),
      ]);
      return say(describeFood(cupboard, freezer), { cupboard, freezer });
    },
  });
  offerChanges(server, caller);
}
