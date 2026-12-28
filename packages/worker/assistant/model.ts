/** The one interface to a model provider (docs/interfaces.md section 6). */
import type { AssistantJob, JpegImage } from '@cooking-assistant/core';
import config from '../config/assistant.json';
import type { Env } from '../env.ts';
import { exampleModel } from './example-model.ts';

export interface ModelRequest {
  job: AssistantJob;
  /** What the job is and its rules, from prompts/. */
  instructions: string;
  /** Everything the job may know, and what the person asked. */
  input: string;
  image?: JpegImage | undefined;
  /** JSON Schema of the only answer that will be accepted. */
  answerSchema: object;
  maxOutputTokens: number;
}

export interface ModelReply {
  /** Unchecked. Whoever asked decides whether it can be used. */
  answer: unknown;
  usage: { inputTokens: number; outputTokens: number };
}

export interface Model {
  /** True when its answers are made up, so that every screen can say so. */
  isExample: boolean;
  ask: (env: Env, request: ModelRequest) => Promise<ModelReply>;
}

/** Add a provider here, and name it in config/assistant.json. Nothing else changes. */
const PROVIDERS: Readonly<Record<string, Model>> = { example: exampleModel };

export function configuredModel(): Model {
  const model = PROVIDERS[config.provider];
  if (!model) throw new Error(`No model provider is called ${config.provider}`);
  return model;
}
