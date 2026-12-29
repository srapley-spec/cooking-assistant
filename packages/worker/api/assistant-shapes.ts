/** What the assistant, drafts, proposals, hearts, feedback and photos may be sent. */
import * as z from 'zod';
import config from '../config/assistant.json';
import { document } from './data-shapes.ts';
import { person, text } from './shapes.ts';

const id = z.string().min(1).max(200);
const words = z.string().trim().max(config.maxTextLength);

const image = z.object({ type: z.literal('image/jpeg'), data: z.base64().min(1) });

/** `level` and `id`: the menu, course, recipe or planned step something is about. */
export const target = z.object({ level: z.enum(['menu', 'course', 'recipe', 'step']), id });

export const assistant = z.discriminatedUnion('job', [
  z.object({ job: z.literal('adjust'), text: words.min(1), context: z.object({ plan: id }) }),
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
  z.object({
    job: z.literal('capture'),
    text: words.default(''),
    context: z.object({ link: z.string().trim().max(2000).optional() }).default({}),
    image: image.optional(),
  }),
  z.object({ job: z.literal('debrief'), text: words.min(1), context: z.object({ cook: id }) }),
  z.object({ job: z.literal('preference'), text: words.min(1) }),
]);

/** The proposals to accept together. */
export const together = z.object({
  ids: z
    .array(id)
    .min(1)
    .max(config.maxProposals * 2),
});

export const draft = z.object({ recipe: document, parts: z.array(document).max(50).default([]) });
export const heart = z.object({ by: person, target, on: z.boolean() });
export const feedback = z.object({
  by: person.optional(),
  target: target.optional(),
  text,
  verdict: z.enum(['keep', 'change', 'note']).default('note'),
});
export const note = z.object({ by: person.optional(), text });
export const photo = z.object({
  image,
  target,
  cook: id.optional(),
  caption: text.optional(),
});
