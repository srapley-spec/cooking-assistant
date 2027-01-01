/** A model that gives the answers a test has written, and remembers what it was asked. */
import type { Model, ModelRequest } from '../assistant/model.ts';

export interface ScriptedModel extends Model {
  asked: ModelRequest[];
}

/** One answer per request, in order. An Error is thrown instead of given. */
export function scriptedModel(...answers: unknown[]): ScriptedModel {
  const asked: ModelRequest[] = [];
  return {
    asked,
    isExample: false,
    ask(_, request) {
      const answer = answers[asked.length];
      asked.push(request);
      if (answer instanceof Error) return Promise.reject(answer);
      return Promise.resolve({ answer, usage: { inputTokens: 10, outputTokens: 5 } });
    },
  };
}

/** What the model was told, as the job wrote it. */
export const toldTo = ({ asked }: ScriptedModel, request = 0) =>
  JSON.parse(asked[request]?.input ?? 'null') as {
    facts: Record<string, unknown>;
    person: string;
    saidBefore?: { by: string; text: string }[];
    lastAnswerWasRefusedBecause?: { path: string; message: string }[];
    lastAnswer?: unknown;
  };
