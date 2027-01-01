/**
 * What the assistant can suggest keeping. Each tool leaves a proposal in the app, which does nothing
 * until a person accepts it. The one exception is whose picture is whose, which is done at once.
 */
import type { McpServer } from '@modelcontextprotocol/server';
import { FACE_NAMES, FACES } from '@cooking-assistant/core';
import * as z from 'zod';
import { ApiError } from '../api/api-error.ts';
import * as said from '../api/assistant-shapes.ts';
import { PEOPLE, text } from '../api/shapes.ts';
import limits from '../config/limits.json';
import wording from '../config/wording.json';
import { cookedMeal } from '../cooks/meal.ts';
import { giveFacesNow, inWords } from '../proposals/faces.ts';
import { propose } from '../proposals/propose.ts';
import { showProposals } from '../proposals/show.ts';
import { proposeTaste } from '../proposals/tastes.ts';
import type { FeedbackChange, RecipeChange } from '../proposals/types.ts';
import { latestCook } from '../store/cooks.ts';
import { CHANGES, offer, say, type Caller } from './answer.ts';
import { describeProposal } from './describe.ts';

const from = 'voice';
const id = z.string().min(1).max(200);
const recipeChange = z.object({
  recipe: id.describe('The id of the recipe.'),
  path: id.describe(
    'Where in the recipe, as names and ids joined by "/", for example "steps/roast/minutes" or ' +
      '"ingredients/salt". A list whose items have no id takes a position from 0.',
  ),
  after: z
    .unknown()
    .refine((value) => value !== undefined, 'Say what it should be, or null to remove it')
    .describe('The new value, of the same kind as the one in get_recipe. Null removes it.'),
  reason: text.describe('Why, in the words of the person.'),
});

const looks = FACES.map((face) => `${face} (${FACE_NAMES[face].toLowerCase()})`).join(', ');
const whoIsWho = z.object({
  faces: z
    .array(
      z.object({
        name: text.describe('What the person is called.'),
        face: z.enum(FACES).describe(`One of: ${looks}.`),
      }),
    )
    .min(1)
    .max(FACES.length),
});

const taste = z.object({
  who: text.describe('What the person or the family is called.'),
  isGroup: z
    .boolean()
    .describe('True for a family or other group. One that is not listed is added on acceptance.'),
  members: z
    .array(text)
    .max(limits.maxGroupMembers)
    .optional()
    .describe('Who is in a group that is not listed yet, by name, if somebody has said.'),
  kind: id.describe('The kind of choice, as recipes name it, for example vegetable-doneness.'),
  option: id.describe('The id of the option they like, for example soft.'),
});

async function wait(env: Caller['env'], change: RecipeChange | FeedbackChange, reason: string) {
  const proposals = await showProposals(env, await propose(env, change, { reason, from }));
  return say(proposals.map(describeProposal).join('\n'), { proposals });
}

/** The cook in progress, or the last one, so a meal can be talked over once it has ended. */
export async function cookTalkedAbout({ env }: Caller): Promise<string> {
  const cook = await latestCook(env);
  if (!cook) throw new ApiError('not-found', 'Nothing has been cooked yet.');
  return cook.id;
}

/** The cook a change to a recipe came out of, if that recipe was in it. */
async function cookOf({ env }: Caller, recipe: string): Promise<string | undefined> {
  const cook = await latestCook(env);
  if (!cook) return undefined;
  return (await cookedMeal(env, cook.id)).recipeIds.includes(recipe) ? cook.id : undefined;
}

function offerTaste(server: McpServer, { env }: Caller) {
  offer(server, 'suggest_taste', {
    title: 'Suggest how someone likes their food',
    description:
      'Suggests how a person or a family likes one kind of thing, such as vegetables soft. Only ' +
      "what somebody has said: never guess. It waits in the app for a person's yes. If it is there " +
      'already it says so. An allergy or a diet is not a taste.',
    inputSchema: taste,
    annotations: CHANGES,
    async run(asked) {
      const proposals = await showProposals(
        env,
        await proposeTaste(env, asked, { reason: wording.tasteSaid, from }),
      );
      return say(proposals.map(describeProposal).join('\n'), { proposals });
    },
  });
}

export function offerSavingTools(server: McpServer, caller: Caller) {
  const { env, person } = caller;
  offer(server, 'propose_change', {
    title: 'Suggest a change to a recipe',
    description:
      'Suggests one change to a saved recipe, for next time. It changes nothing by itself: a ' +
      'person accepts or rejects it in the app. Read the recipe with get_recipe first.',
    inputSchema: recipeChange,
    annotations: CHANGES,
    async run({ recipe, path, after, reason }) {
      const cook = await cookOf(caller, recipe);
      return wait(env, { kind: 'recipe', recipe, path, value: after, cook }, reason);
    },
  });
  offer(server, 'save_feedback', {
    title: 'Keep what someone thought',
    description:
      'Keeps what someone thought of a dish or step in the cook in progress, or the last one. It ' +
      `waits in the app for a person's yes. "by" is whose opinion it is, one of: ` +
      `${PEOPLE.join(', ')}. Leave it out for the person you are talking to.`,
    inputSchema: said.feedback.extend({ target: said.target }),
    annotations: CHANGES,
    async run({ by = person, ...feedback }) {
      const cook = await cookTalkedAbout(caller);
      return wait(env, { kind: 'feedback', cook, by, ...feedback }, wording.saidByVoice);
    },
  });
  offer(server, 'save_note', {
    title: 'Keep a note',
    description:
      'Keeps a note about the whole of the cook in progress, or the last one. It waits in the ' +
      "app for a person's yes.",
    inputSchema: said.note.pick({ text: true }),
    annotations: CHANGES,
    async run({ text: words }) {
      const cook = await cookTalkedAbout(caller);
      const note = { cook, by: person, text: words, target: null, verdict: 'note' } as const;
      return wait(env, { kind: 'feedback', ...note }, wording.saidByVoice);
    },
  });
  offerTaste(server, caller);
  offer(server, 'suggest_faces', {
    title: 'Say whose picture is whose',
    description:
      'Gives people their cartoon face in the app, at once. Only when the person says who is who: ' +
      'never guess. It leaves alone anyone who has a picture, and adds anyone not listed, with a ' +
      'heart to give.',
    inputSchema: whoIsWho,
    annotations: CHANGES,
    async run({ faces }) {
      const given = await giveFacesNow(env, faces);
      return say(`In the app now. ${inWords(given)}.`, { faces: given });
    },
  });
}
