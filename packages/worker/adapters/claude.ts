/** Asks Claude, through Anthropic's API (docs/interfaces.md section 6). */
import Anthropic from '@anthropic-ai/sdk';
import type { Model, ModelRequest } from '../assistant/model.ts';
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

export const claudeModel: Model = {
  isExample: false,
  async ask(env, request) {
    // Trying again here would spend money that the monthly cap has not counted.
    const client = new Anthropic({
      apiKey: env.MODEL_API_KEY ?? null,
      maxRetries: 0,
      timeout: config.timeoutSeconds * 1000,
    });
    const reply = await client.messages
      .stream({
        model: config.model,
        max_tokens: request.maxOutputTokens,
        output_config: { effort: config.effort as 'medium' },
        system: systemFor(request),
        messages: [{ role: 'user', content: contentFor(request) }],
      })
      .finalMessage();
    const { input_tokens: inputTokens, output_tokens: outputTokens } = reply.usage;
    return { answer: answerIn(reply), usage: { inputTokens, outputTokens } };
  },
};
