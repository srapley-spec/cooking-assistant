import type { JpegImage } from '@cooking-assistant/core';
import type * as z from 'zod';
import type { assistant } from '../api/assistant-shapes.ts';
import type { Env } from '../env.ts';
import { cleanPhoto } from '../photos/jpeg.ts';
import { adjust } from './jobs/adjust.ts';
import { changeRecipe } from './jobs/change-recipe.ts';
import { askStep } from './jobs/ask-step.ts';
import { capture } from './jobs/capture.ts';
import { debrief } from './jobs/debrief.ts';
import { invent } from './jobs/invent.ts';
import { listFreezer } from './jobs/list-freezer.ts';
import { preference } from './jobs/preference.ts';
import type { Model } from './model.ts';

export type AskedJob = z.infer<typeof assistant>;

// Where and when a photo was taken is nobody's business, the model's included.
const cleaned = (image: JpegImage): JpegImage => ({
  type: image.type,
  data: cleanPhoto(image).toBase64(),
});

/** The photos sent with a job. `image` is the older way to send just one. */
const photosIn = ({ images, image }: { images?: JpegImage[]; image?: JpegImage }): JpegImage[] =>
  (images ?? (image ? [image] : [])).map(cleaned);

export async function runJob(env: Env, model: Model, asked: AskedJob, by: string) {
  const given = { env, model, by, text: asked.text };
  switch (asked.job) {
    case 'adjust':
      return adjust({ ...given, context: asked.context });
    case 'change-recipe':
      return changeRecipe({ ...given, context: asked.context });
    case 'ask-step':
      return askStep({ ...given, context: asked.context });
    case 'capture':
      return capture({ ...given, context: asked.context, images: photosIn(asked) });
    case 'debrief':
      return debrief({ ...given, context: asked.context });
    case 'invent':
      return invent({ ...given, context: asked.context });
    case 'list-freezer':
      return listFreezer({ ...given, context: undefined, images: photosIn(asked) });
    case 'preference':
      return preference({ ...given, context: undefined });
  }
}
