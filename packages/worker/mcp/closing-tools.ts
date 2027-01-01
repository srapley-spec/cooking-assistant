/**
 * Closing a cook: a photo of the food, and ending it. Both are done at once, because the person
 * asked for exactly that. Neither makes anything public.
 */
import type { McpServer } from '@modelcontextprotocol/server';
import type { Target } from '@cooking-assistant/core';
import * as z from 'zod';
import { ApiError } from '../api/api-error.ts';
import * as said from '../api/assistant-shapes.ts';
import { finishCook } from '../cooks/finish.ts';
import { cookedMeal, requireTarget } from '../cooks/meal.ts';
import { cleanPhoto } from '../photos/jpeg.ts';
import { activeCook } from '../store/cooks.ts';
import { addPhoto } from '../store/photos.ts';
import { CHANGES, offer, say, type Caller } from './answer.ts';
import { cookTalkedAbout } from './saving-tools.ts';

const photo = z.object({
  content: said.photo.shape.image.shape.data.describe('The photo: a JPEG file, as base64.'),
  target: said.target
    .optional()
    .describe('What it is a photo of. Leave it out when only one dish was cooked.'),
  caption: said.photo.shape.caption,
});

/** What a photo is of when nobody says: the dish, if there was only one. */
function onlyDish(dishes: string[]): Target {
  const [dish, ...others] = dishes;
  if (dish === undefined || others.length > 0) {
    throw new ApiError('invalid', 'Say which dish the photo is of.');
  }
  return { level: 'recipe', id: dish };
}

export function offerClosingTools(server: McpServer, caller: Caller) {
  const { env } = caller;
  offer(server, 'add_photo', {
    title: 'Add a photo of the food',
    description:
      'Adds a photo of the food to the cook in progress, or the last one, at once. The newest ' +
      "photo of a dish is its picture in the app. Only the person's own photo, only when they " +
      'ask, and never one with a person in it. It is not made public.',
    inputSchema: photo,
    annotations: CHANGES,
    async run({ content, target, caption }) {
      const cook = await cookTalkedAbout(caller);
      const meal = await cookedMeal(env, cook);
      const of = target ?? onlyDish(meal.dishes);
      requireTarget(meal, of);
      const image = cleanPhoto({ type: 'image/jpeg', data: content });
      const id = await addPhoto(env, { image, target: of, cook, caption });
      return say('The photo is in the app now.', { id, cook, target: of });
    },
  });
  offer(server, 'end_cook', {
    title: 'End the cook',
    description:
      'Ends the cook in progress for everybody, and keeps its record in the app. It cannot be ' +
      'started again. Only when the person asks to end, finish or close it, never because the ' +
      'last step is done. Steps nobody confirmed stay unconfirmed. It is not made public.',
    inputSchema: z.object({}),
    annotations: { ...CHANGES, destructiveHint: true },
    async run() {
      const cook = await activeCook(env);
      if (!cook) return say('Nothing is being cooked at the moment.');
      await finishCook(env, cook.id);
      return say('The cook has ended, and its record is in the app.', { id: cook.id });
    },
  });
}
