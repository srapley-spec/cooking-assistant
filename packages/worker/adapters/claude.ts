/** Asks Claude, through Anthropic's API (docs/interfaces.md section 6). */
import Anthropic from '@anthropic-ai/sdk';
import type { Model, ModelRequest } from '../assistant/model.ts';
import { NotStarted } from '../assistant/not-started.ts';
import config from '../config/assistant.json';

/**
 * The answer's schema is put in words, not enforced by the API, because a change may set a field
 * of any type and the API cannot enforce that. Whoever asked checks every answer against it.
 */
const systemFor = ({ instructions, answerSchema }: ModelRequest): string =>
  `${instructions}\nThe schema your answer must fit:\n${JSON.stringify(answerSchema)}`;

function contentFor({ input, image }: ModelRequest): Anthropic.ContentBlockParam[] {
  const text = { type: 'text' as const, text: input };
  if (!image) return [text];
  const source = { type: 'base64' as const, media_type: image.type, data: image.data };
  return [{ type: 'image', source }, text];
}

/** Undefined when it was cut short, refused or not JSON. That is refused like any wrong answer. */
function answerIn({ stop_reason, content }: Anthropic.Message): unknown {
  if (stop_reason !== 'end_turn') return undefined;
  const text = content.findLast((block) => block.type === 'text')?.text ?? '';
  try {
    return JSON.parse(text.trim().replaceAll(/^```(?:json)?|```$/g, '')) as unknown;
  } catch {
    return undefined;
  }
}

/** An HTTP status in place of a stream, such as for a wrong key or a busy spell, is never charged. */
const asRefusal = (thrown: unknown): unknown =>
  thrown instanceof Anthropic.APIError && typeof thrown.status === 'number'
    ? new NotStarted(`Status ${thrown.status}`)
    : thrown;

export const claudeModel: Model = {
  isExample: false,
  async ask(env, request) {
    // Trying again here would spend money that the monthly cap has not counted.
    const client = new Anthropic({ apiKey: env.MODEL_API_KEY ?? null, maxRetries: 0 });
    // The library's own time limit stops counting once a stream opens. This one does not.
    const signal = AbortSignal.timeout(config.timeoutSeconds * 1000);
    const reply = await client.messages
      .stream(
        {
          model: config.model,
          max_tokens: request.maxOutputTokens,
          output_config: { effort: request.effort as 'medium' },
          system: systemFor(request),
          messages: [{ role: 'user', content: contentFor(request) }],
        },
        { signal },
      )
      .finalMessage()
      .catch((thrown: unknown) => {
        throw asRefusal(thrown);
      });
    const { input_tokens: inputTokens, output_tokens: outputTokens } = reply.usage;
    return { answer: answerIn(reply), usage: { inputTokens, outputTokens } };
  },
};
