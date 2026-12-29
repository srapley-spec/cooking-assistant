import type * as z from 'zod';
import type { assistant } from '../api/assistant-shapes.ts';
import type { Env } from '../env.ts';
import { cleanPhoto } from '../photos/jpeg.ts';
import { toBase64 } from '../adapters/github.ts';
import { adjust } from './jobs/adjust.ts';
import { changeRecipe } from './jobs/change-recipe.ts';
import { askStep } from './jobs/ask-step.ts';
import { capture } from './jobs/capture.ts';
import { debrief } from './jobs/debrief.ts';
import { preference } from './jobs/preference.ts';
import type { Model } from './model.ts';

export type AskedJob = z.infer<typeof assistant>;

export async function runJob(env: Env, model: Model, asked: AskedJob, by: string) {
  const given = { env, model, by, text: asked.text };
  switch (asked.job) {
    case 'adjust':
      return adjust({ ...given, context: asked.context });
    case 'change-recipe':
      return changeRecipe({ ...given, context: asked.context });
    case 'ask-step':
      return askStep({ ...given, context: asked.context });
    case 'capture': {
      // Where and when the photo was taken is nobody's business, the model's included.
      const image = asked.image && {
        type: asked.image.type,
        data: toBase64(cleanPhoto(asked.image)),
      };
      return capture({ ...given, context: asked.context, image });
    }
    case 'debrief':
      return debrief({ ...given, context: asked.context });
    case 'preference':
      return preference({ ...given, context: undefined });
  }
}
