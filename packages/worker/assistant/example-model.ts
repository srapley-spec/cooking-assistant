/** Stands in for a model until there is a key for one. It always gives the same answer. */
import type { AssistantJob } from '@cooking-assistant/core';
import adjust from '../data/example-replies/adjust.json';
import askStep from '../data/example-replies/ask-step.json';
import capture from '../data/example-replies/capture.json';
import debrief from '../data/example-replies/debrief.json';
import preference from '../data/example-replies/preference.json';
import type { Model } from './model.ts';

const ANSWERS: Readonly<Record<AssistantJob, unknown>> = {
  adjust,
  'ask-step': askStep,
  capture,
  debrief,
  preference,
};

export const exampleModel: Model = {
  isExample: true,
  ask: (_, { job }) =>
    Promise.resolve({ answer: ANSWERS[job], usage: { inputTokens: 0, outputTokens: 0 } }),
};
