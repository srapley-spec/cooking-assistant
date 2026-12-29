import type { AssistantReply, JpegImage } from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import type { Model } from './model.ts';

/** What every job is given. */
export interface JobInput<Context> {
  env: Env;
  model: Model;
  /** Whoever uses the device that asked. */
  by: string;
  text: string;
  context: Context;
  /** Photos to read, in order. */
  images?: JpegImage[];
}

/** A job answers with a draft, proposals, ideas or words. It never changes anything itself. */
export type Job<Context> = (
  input: JobInput<Context>,
) => Promise<Pick<AssistantReply, 'proposals' | 'draft' | 'answer' | 'ideas' | 'frozen'>>;
