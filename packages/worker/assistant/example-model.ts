/** Stands in for a model until there is a key for one. It always gives the same answer. */
import type { AssistantJob } from '@cooking-assistant/core';
import adjust from '../data/example-replies/adjust.json';
import askStep from '../data/example-replies/ask-step.json';
import capture from '../data/example-replies/capture.json';
import changeDraft from '../data/example-replies/change-draft.json';
import changeRecipe from '../data/example-replies/change-recipe.json';
import debrief from '../data/example-replies/debrief.json';
import ideas from '../data/example-replies/ideas.json';
import invent from '../data/example-replies/invent.json';
import listFreezer from '../data/example-replies/list-freezer.json';
import preference from '../data/example-replies/preference.json';
import type { Model } from './model.ts';

const ANSWERS: Readonly<Record<AssistantJob, unknown>> = {
  adjust,
  'ask-step': askStep,
  'change-draft': changeDraft,
  'change-recipe': changeRecipe,
  capture,
  debrief,
  ideas,
  invent,
  'list-freezer': listFreezer,
  preference,
};

/** The first recipe the job was told about, so that the example is about something real. */
function firstRecipe(input: string): string {
  const { facts } = JSON.parse(input) as { facts: { recipes?: { id: string }[] } };
  return facts.recipes?.[0]?.id ?? '';
}

export const exampleModel: Model = {
  isExample: true,
  ask(_, { job, input }) {
    const text = JSON.stringify(ANSWERS[job])
      .replaceAll('$first', firstRecipe(input))
      .replaceAll('$new', crypto.randomUUID().slice(0, 8));
    return Promise.resolve({
      answer: JSON.parse(text) as unknown,
      usage: { inputTokens: 0, outputTokens: 0 },
    });
  },
};
