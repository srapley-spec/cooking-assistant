/** Asks the model one question and gives back only an answer that passed every check. */
import type { AssistantJob, JpegImage, Problem } from '@cooking-assistant/core';
import * as z from 'zod';
import { ApiError } from '../api/api-error.ts';
import config from '../config/assistant.json';
import type { Env } from '../env.ts';
import { reserve, settle } from '../store/model-usage.ts';
import type { Model, ModelRequest } from './model.ts';
import { NotStarted } from './not-started.ts';
import { PROMPTS } from './prompts/index.ts';

/** What came of checking an answer: something to use, or what is wrong with it. */
export type Judged<T> = { ok: true; value: T } | { ok: false; errors: Problem[] };

export interface Question<Shape extends z.ZodType, T> {
  job: AssistantJob;
  /** What the person said. */
  text: string;
  /** Facts for the model, as data. Never a secret, a sign-in or a name. */
  facts: object;
  images?: JpegImage[] | undefined;
  shape: Shape;
  /** Checks what a shape cannot express. */
  judge: (answer: z.infer<Shape>) => Judged<T> | Promise<Judged<T>>;
}

const asInput = (text: string, facts: object, errors: Problem[]) =>
  JSON.stringify({
    facts,
    person: text,
    ...(errors.length > 0 && { lastAnswerWasRefusedBecause: errors }),
  });

/** More than it can come to, so that the cap holds. */
const mostTokens = ({ instructions, input, answerSchema, images }: ModelRequest) => ({
  inputTokens:
    Math.ceil(
      (instructions.length + input.length + JSON.stringify(answerSchema).length) /
        config.charactersPerToken,
    ) +
    images.length * config.tokensPerImage,
  outputTokens: config.maxOutputTokens,
});

function fits<Shape extends z.ZodType>(shape: Shape, answer: unknown): Judged<z.infer<Shape>> {
  const result = shape.safeParse(answer);
  if (result.success) return { ok: true, value: result.data };
  const errors = result.error.issues.map(({ path, message }) => ({
    path: path.join('/'),
    message,
  }));
  return { ok: false, errors };
}

const NOTHING = { inputTokens: 0, outputTokens: 0 };

async function send(env: Env, model: Model, request: ModelRequest): Promise<unknown> {
  const entry = await reserve(env, request.job, mostTokens(request));
  try {
    const { answer, usage } = await model.ask(env, request);
    await settle(env, entry, usage);
    return answer;
  } catch (thrown) {
    if (thrown instanceof NotStarted) await settle(env, entry, NOTHING);
    // Its text could hold part of the request, so only the kind of failure is logged.
    console.warn('The model did not answer', thrown instanceof Error ? thrown.name : 'unknown');
    throw new ApiError('unavailable', 'The assistant is not answering. Try again.');
  }
}

export async function askModel<Shape extends z.ZodType, T>(
  env: Env,
  model: Model,
  { job, text, facts, images = [], shape, judge }: Question<Shape, T>,
): Promise<T> {
  const answerSchema = z.toJSONSchema(shape, { unrepresentable: 'any' });
  let errors: Problem[] = [];
  for (let attempt = 0; attempt < config.maxAttempts; attempt += 1) {
    const answer = await send(env, model, {
      job,
      instructions: PROMPTS[job],
      input: asInput(text, facts, errors),
      images,
      answerSchema,
      maxOutputTokens: config.maxOutputTokens,
    });
    const fitted = fits(shape, answer);
    const judged = fitted.ok ? await judge(fitted.value) : fitted;
    if (judged.ok) return judged.value;
    ({ errors } = judged);
  }
  console.warn('The model gave no usable answer', job, errors.length);
  throw new ApiError('unavailable', 'The assistant’s answer could not be used. Try again.');
}
