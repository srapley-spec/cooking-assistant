/** What the assistant can look up that does not depend on a cook being in progress. */
import { forReadingOut } from '@cooking-assistant/core';
import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';
import { ApiError } from '../api/api-error.ts';
import { library } from '../data/library.ts';
import { measuredAtHome } from '../cooks/measured.ts';
import { suggestedFor, whatWasSuggested } from '../proposals/recipe-changes.ts';
import { getKitchen } from '../store/kitchen.ts';
import { offer, READS, say, type Caller } from './answer.ts';
import { describeKitchen, describeRecipe } from './describe.ts';

export function offerReadingTools(server: McpServer, { env }: Caller) {
  offer(server, 'get_recipe', {
    title: 'Read a recipe',
    description:
      'One saved recipe, as it is written. Its id is in find_recipes, and is the recipeId of a ' +
      'step in get_cook_state. Each of its `parts` is a recipe to read too. `suggested` is the ' +
      'set of changes sent for it that nobody has answered yet. ' +
      'It does not show what was changed for one meal: during a cook, get_cook_state is right. ' +
      '`allergens` is all that is known about each allergen in the whole dish. Call it free of ' +
      'one only if its status is free: unchecked means nobody has read the packets.',
    inputSchema: z.object({ id: z.string().min(1) }),
    annotations: READS,
    async run({ id }) {
      const { recipes } = await library(env);
      const recipe = Object.hasOwn(recipes, id) ? recipes[id] : undefined;
      if (!recipe) throw new ApiError('not-found', 'There is no recipe with that id.');
      const read = forReadingOut(recipe, recipes);
      const suggested = (await suggestedFor(env, id)).flatMap(whatWasSuggested);
      return say(describeRecipe(read), { ...read, ...(suggested.length > 0 && { suggested }) });
    },
  });
  offer(server, 'get_kitchen', {
    title: 'See what the kitchen has',
    description:
      'The equipment in the home kitchen, its settings and how it behaves. `measured` is what it really did at earlier meals. Use it before ' +
      'suggesting what to cook something in. The list is private: do not repeat it elsewhere.',
    inputSchema: z.object({}),
    annotations: READS,
    async run() {
      const { kitchen } = await getKitchen(env);
      return kitchen
        ? say(describeKitchen(kitchen), { ...kitchen, measured: await measuredAtHome(env) })
        : say('No kitchen list has been saved yet.');
    },
  });
}
