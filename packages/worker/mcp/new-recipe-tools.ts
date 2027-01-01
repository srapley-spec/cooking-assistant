/**
 * What lets a chat write a recipe and put it in the app, where it waits for a person to save it. It
 * is held to the same checks as one the app's own assistant writes.
 */
import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';
import { ApiError } from '../api/api-error.ts';
import { text } from '../api/shapes.ts';
import { cupboardAtHome } from '../assistant/cupboard.ts';
import { howMany, whoIsEating } from '../assistant/eating.ts';
import { equipmentAtHome } from '../assistant/facts.ts';
import { unsuited } from '../assistant/made-to-be.ts';
import { everythingIn, judgeMadeUp, madeUpRecipes } from '../assistant/made-up.ts';
import { formatFacts } from '../assistant/new-recipes.ts';
import { rulesForNew } from '../assistant/prompts/index.ts';
import { NOBODY, pseudonyms } from '../assistant/pseudonyms.ts';
import { tastesOf } from '../assistant/tastes.ts';
import { keepCopyFresh } from '../data/copy.ts';
import { library } from '../data/library.ts';
import type { Env } from '../env.ts';
import { freezerContents } from '../meals/frozen.ts';
import { addDraft, getDraft } from '../store/drafts.ts';
import { CHANGES, offer, READS, say, type Caller } from './answer.ts';
import { describeNew } from './describe.ts';
import { tellDraft } from './tell-draft.ts';

/** Nobody's needs are in it (D781), so the chat is told to ask. */
const ASK_FIRST = [
  'Before you write it, ask whether anybody eating cannot have something, unless they have said. ' +
    'The app does not tell you. Keep to everything they say about it.',
  'Always ask how much to make, unless they have said: enough for so many people, or as much as ' +
    'what they have of one ingredient makes, such as 5 bananas. For people, set `serves` to that ' +
    'many. For an ingredient, use exactly that much of it, name it with their word, set ' +
    '`keyIngredient` to its id and `fixedAmounts` to true, and fit everything else to it.',
  'Use what they say they have first. Ask about fresh food, because nobody lists it.',
];

async function homeOf(env: Env) {
  const books = await library(env);
  const eating = await whoIsEating(env, undefined);
  const names = pseudonyms(eating.household ?? NOBODY);
  const kitchen = await equipmentAtHome(env);
  return { books, eating, names, kitchen, tastes: tastesOf(eating, books.recipes, names.hide) };
}

async function whatToKnow(env: Env) {
  await keepCopyFresh(env);
  const { books, eating, kitchen, tastes } = await homeOf(env);
  const { things: freezer } = await freezerContents(env);
  const eaters = howMany(eating);
  return {
    ...formatFacts(books),
    ...(eaters !== undefined && { eating: eaters }),
    tastes,
    foods: books.foodSafety?.foods ?? {},
    ...kitchen,
    ...(await cupboardAtHome(env)),
    freezer,
  };
}

const howMuchWanted = z.discriminatedUnion('by', [
  z.object({ by: z.literal('people'), people: z.number().int().min(1).max(100) }),
  z.object({
    by: z.literal('ingredient'),
    item: z.string().trim().min(1).max(200).describe('In their words, such as ripe bananas.'),
    quantity: z.number().positive(),
    unit: z.string().min(1).max(20).optional().describe('Such as g. Left out for a count.'),
  }),
]);

const { shape } = madeUpRecipes;
const written = z.object({
  asked: text.describe('What the person asked for, in their words.'),
  howMuch: howMuchWanted.describe(
    'What they said when you asked how much to make. Ask: never choose for them.',
  ),
  recipe: shape.recipe.describe('Fits recipe.schema.json in `facts.recipeFormat`.'),
  parts: shape.parts.default([]).describe('New recipes that it uses as parts. Usually none.'),
  foodsUsed: shape.foodsUsed.describe('The id of every food in `facts.foods` that is in it.'),
  flags: shape.flags
    .default([])
    .describe('What you are least sure of: its path in the recipe, and what to check.'),
});

async function create(env: Env, { asked, howMuch, ...answer }: z.infer<typeof written>) {
  const home = await homeOf(env);
  const judged = judgeMadeUp(answer, { ...home, howMuch });
  if (!judged.ok) {
    throw new ApiError(
      'invalid',
      'Nothing was sent to the app. Put these right and send it all again.',
      judged.errors,
    );
  }
  const { value, better = [] } = judged;
  const flags = [...unsuited(everythingIn(value, home.books.recipes), home.eating), ...value.flags];
  const id = await addDraft(env, {
    ...{ ...value, flags, isExample: false },
    source: { text: asked, images: [] },
  });
  const draft = await getDraft(env, id);
  if (!draft) throw new ApiError('not-found', 'It has been thrown away already.');
  const read = await tellDraft(env, draft, home.names);
  return say(describeNew(read, better), { ...read, ...(better.length > 0 && { better }) });
}

export function offerNewRecipeTools(server: McpServer, { env }: Caller) {
  offer(server, 'get_recipe_rules', {
    title: 'See how to write a recipe for the app',
    description:
      'Call this before create_recipe. `rules` is how a recipe is written, and `facts` what it is ' +
      'written from: the format, the equipment, the cupboard and freezer, how they like things, ' +
      'and the safe temperatures. It is private: use it, and do not repeat it elsewhere.',
    inputSchema: z.object({}),
    annotations: READS,
    async run() {
      const facts = await whatToKnow(env);
      const rules = [...ASK_FIRST, ...rulesForNew(Object.keys(facts))];
      return say('How to write a recipe for the app, and what there is to cook with.', {
        ...{ rules, facts },
      });
    },
  });
  offer(server, 'create_recipe', {
    title: 'Put a new recipe in the app',
    description:
      'Puts a recipe you have written in the app, where a person reads it, saves it and cooks ' +
      'from it. Call get_recipe_rules first, talk the dish through, and send it once they are ' +
      'happy with it. If it is refused, put right what it says and send it again. Once it is ' +
      'there, change it with change_draft and never send it twice. It is not saved until they ' +
      'save it in the app, so give them the link.',
    inputSchema: written,
    annotations: CHANGES,
    run: (wanted) => create(env, wanted),
  });
}
