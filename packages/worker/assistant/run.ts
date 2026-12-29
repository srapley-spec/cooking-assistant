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
import { ideas } from './jobs/ideas.ts';
import { invent } from './jobs/invent.ts';
import { preference } from './jobs/preference.ts';
import type { Model } from './model.ts';

export type AskedJob = z.infer<typeof assistant>;

// Where and when a photo was taken is nobody's business, the model's included.
const cleaned = (image: JpegImage): JpegImage => ({
  type: image.type,
  data: cleanPhoto(image).toBase64(),
});

/** One photo or several, however they were sent. */
const photosIn = ({ image, images }: Extract<AskedJob, { job: 'capture' }>): JpegImage[] =>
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
    case 'ideas':
      return ideas({ ...given, context: asked.context });
    case 'invent':
      return invent({ ...given, context: asked.context });
    case 'preference':
      return preference({ ...given, context: undefined });
  }
}
