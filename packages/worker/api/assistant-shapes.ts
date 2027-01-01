/** What the assistant, drafts, proposals, hearts, feedback and photos may be sent. */
import {
  MAX_FREEZER_PHOTOS,
  MAX_MESSAGES,
  MAX_RECIPE_PHOTOS,
  messagesIn,
  type Recipe,
} from '@cooking-assistant/core';
import * as z from 'zod';
import config from '../config/assistant.json';
import { document } from './data-shapes.ts';
import { person, text } from './shapes.ts';

const id = z.string().min(1).max(200);
const words = z.string().trim().max(config.maxTextLength);

const image = z.object({
  type: z.literal('image/jpeg'),
  data: z.base64().min(1).max(config.maxImageCharacters),
});

const coming = z.object({ ids: z.array(id), others: z.number().int().nonnegative() }).optional();
/** The conversation so far, with room left for so many more messages. */
const said = (room: number) =>
  z
    .array(
      z.object({
        by: z.enum(['person', 'assistant']),
        text: z.string().max(config.maxSaidLength),
      }),
    )
    .max(2 * MAX_MESSAGES)
    .refine((all) => messagesIn(all) + room <= MAX_MESSAGES, 'has too many messages')
    .optional();

/** `level` and `id`: the menu, course, recipe or planned step something is about. */
export const target = z.object({ level: z.enum(['menu', 'course', 'recipe', 'step']), id });

const ingredientWords = z.string().trim().min(1).max(120);
/** Whether a new recipe is sized by the people eating or by what there is of one ingredient. */
const howMuch = z
  .discriminatedUnion('by', [
    z.object({ by: z.literal('people'), people: z.int().positive().max(200) }),
    z.object({
      by: z.literal('ingredient'),
      item: ingredientWords,
      quantity: z.number().positive(),
      unit: z.string().trim().min(1).max(20).optional(),
    }),
  ])
  .optional();

/** A draft as it stands on a screen. What is in it is checked as a recipe before it is used. */
const recipeSent = document.transform((sent) => sent as unknown as Recipe);

export const assistant = z.discriminatedUnion('job', [
  z.object({ job: z.literal('adjust'), text: words.min(1), context: z.object({ plan: id }) }),
  z.object({
    job: z.literal('change-draft'),
    text: words.min(1).max(config.maxSaidLength),
    context: z.object({
      draft: id,
      revision: z.int().nonnegative().optional(),
      recipe: recipeSent,
      parts: z.array(recipeSent).max(50).default([]),
    }),
  }),
  z.object({
    job: z.literal('change-recipe'),
    text: words.min(1),
    context: z.object({ recipe: id }),
  }),
  z.object({
    job: z.literal('ask-step'),
    text: words.min(1),
    context: z.union([z.object({ plan: id, step: id }), z.object({ cook: id, step: id })]),
  }),
  z
    .object({
      job: z.literal('capture'),
      text: words.default(''),
      context: z
        .object({
          link: z.string().trim().max(2000).optional(),
          notes: z.string().trim().max(config.maxSaidLength).optional(),
        })
        .default({}),
      image: image.optional(),
      images: z.array(image).min(1).max(MAX_RECIPE_PHOTOS).optional(),
    })
    .refine((sent) => !(sent.image && sent.images), {
      path: ['images'],
      error: 'send image or images, not both',
    }),
  z.object({ job: z.literal('debrief'), text: words.min(1), context: z.object({ cook: id }) }),
  z.object({
    job: z.literal('invent'),
    text: words.min(1),
    context: z.object({ coming, said: said(0), howMuch }).default({}),
  }),
  z.object({
    job: z.literal('ideas'),
    text: words.min(1).max(config.maxSaidLength),
    context: z.object({ coming, said: said(1) }).default({}),
  }),
  z.object({
    job: z.literal('list-freezer'),
    text: words.default(''),
    images: z.array(image).min(1).max(MAX_FREEZER_PHOTOS).default([]),
  }),
  z.object({ job: z.literal('preference'), text: words.min(1) }),
]);

/** The proposals to accept together. */
export const together = z.object({
  ids: z
    .array(id)
    .min(1)
    .max(config.maxProposals * 2),
});

/** The same, saved as a new recipe that starts from `recipe`. */
export const asNew = together.extend({ recipe: id, name: z.string().trim().min(1).max(120) });

/** The revision the screen shows, so that a change it never showed is not taken back. */
export const putBack = z.object({ revision: z.int().nonnegative().optional() });

export const draft = z.object({
  recipe: document,
  parts: z.array(document).max(50).default([]),
  /** The draft as the screen last had it. Without it, one changed elsewhere since is saved over. */
  revision: z.int().nonnegative().optional(),
  /** The person's word that they cook it already. Without it, it is saved as not cooked yet. */
  cooked: z.boolean().default(false),
});
/** Who may give one is in the private store, so the route checks `by`. */
export const heart = z.object({ by: id, target, on: z.boolean() });
export const feedback = z.object({
  by: person.optional(),
  target: target.optional(),
  text,
  verdict: z.enum(['keep', 'change', 'note']).default('note'),
});
export const note = z.object({ by: person.optional(), text });
export const photo = z.object({
  image,
  small: z
    .object({ ...image.shape, data: image.shape.data.max(config.maxSmallImageCharacters) })
    .optional(),
  target,
  cook: id.optional(),
  caption: text.optional(),
});
