/** Asks the model one question and gives back only an answer that passed every check. */
import type { AssistantJob, JpegImage, Problem, Said } from '@cooking-assistant/core';
import * as z from 'zod';
import { ApiError } from '../api/api-error.ts';
import config from '../config/assistant.json';
import type { Env } from '../env.ts';
import { reserve, settle } from '../store/model-usage.ts';
import type { Model, ModelRequest } from './model.ts';
import { NotStarted } from './not-started.ts';
import { PROMPTS } from './prompts/index.ts';

/**
 * What came of checking an answer: something to use, or what is wrong with it. `better` is what
 * would improve an answer that can be used: worth asking for once more, and never worth losing it.
 */
export type Judged<T> =
  { ok: true; value: T; better?: Problem[] } | { ok: false; errors: Problem[] };

export interface Question<Shape extends z.ZodType, T> {
  job: AssistantJob;
  /** What the person said. */
  text: string;
  /** The conversation before that, oldest first. */
  said?: readonly Said[] | undefined;
  /** Facts for the model, as data. Never a secret, a sign-in or a name. */
  facts: object;
  images?: JpegImage[] | undefined;
  shape: Shape;
  /** Checks what a shape cannot express. */
  judge: (answer: z.infer<Shape>) => Judged<T> | Promise<Judged<T>>;
}

type Asked = Pick<Question<z.ZodType, unknown>, 'text' | 'said' | 'facts'>;

/** Why it is asked again. The answer itself is there only if it is worth mending. */
interface Again {
  errors: Problem[];
  answer?: unknown;
}

const asInput = ({ text, said = [], facts }: Asked, { errors, answer }: Again) =>
  JSON.stringify({
    facts,
    ...(said.length > 0 && { saidBefore: said }),
    person: text,
    ...(errors.length > 0 && { lastAnswerWasRefusedBecause: errors }),
    ...(answer !== undefined && { lastAnswer: answer }),
  });

/** More than it can come to, so that the cap holds. */
const mostTokens = ({
  instructions,
  input,
  answerSchema,
  images,
  maxOutputTokens,
}: ModelRequest) => ({
  inputTokens:
    Math.ceil(
      (instructions.length + input.length + JSON.stringify(answerSchema).length) /
        config.charactersPerToken,
    ) +
    images.length * config.tokensPerImage,
  outputTokens: maxOutputTokens,
});

/** A job can be given less room than the others, so that a cheap one stays cheap. */
function roomFor(job: AssistantJob): Pick<ModelRequest, 'effort' | 'maxOutputTokens'> {
  const { effort, maxOutputTokens } = config;
  const own: Partial<Record<AssistantJob, object>> = config.jobs;
  return { effort, maxOutputTokens, ...own[job] };
}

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
  { job, images = [], shape, judge, ...asked }: Question<Shape, T>,
): Promise<T> {
  const answerSchema = z.toJSONSchema(shape, { unrepresentable: 'any' });
  const askOnce = async (again: Again) => {
    const answer = await send(env, model, {
      job,
      instructions: PROMPTS[job],
      input: asInput(asked, again),
      images,
      answerSchema,
      ...roomFor(job),
    });
    const fitted = fits(shape, answer);
    return { answer, judged: fitted.ok ? await judge(fitted.value) : fitted };
  };

  let again: Again = { errors: [] };
  let usable: { value: T } | undefined;
  for (let attempt = 0; attempt < config.maxAttempts; attempt += 1) {
    let given: Awaited<ReturnType<typeof askOnce>>;
    try {
      given = await askOnce(again);
    } catch (thrown) {
      if (usable) return usable.value;
      throw thrown;
    }
    const { answer, judged } = given;
    if (judged.ok) {
      const { value, better = [] } = judged;
      if (better.length === 0) return value;
      usable = { value };
      again = { errors: better, answer };
    } else {
      again = { errors: judged.errors };
    }
  }
  if (usable) return usable.value;
  console.warn('The model gave no usable answer', job, again.errors.length);
  throw new ApiError('unavailable', 'The assistant’s answer could not be used. Try again.');
}
