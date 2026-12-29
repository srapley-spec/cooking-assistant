import { env } from 'cloudflare:workers';
import { expect, test } from 'vitest';
import { configuredModel, type ModelRequest } from '../assistant/model.ts';
import config from '../config/assistant.json';
import { fakeOutside } from '../test/app.ts';
import { claudeModel } from './claude.ts';

const KEY = 'invented-model-key-for-tests';
const withKey = { ...env, MODEL_API_KEY: KEY };
const request: ModelRequest = {
  job: 'capture',
  instructions: 'Read the recipe.',
  input: '{"person":"Soup"}',
  answerSchema: { type: 'object' },
  maxOutputTokens: 500,
};

/** A reply as the API streams it: one event for each part. */
function streamed(text: string, stop_reason = 'end_turn'): Response {
  const message = {
    ...{ id: 'msg_1', type: 'message', role: 'assistant', model: config.model, content: [] },
    ...{ stop_reason: null, stop_sequence: null, usage: { input_tokens: 40, output_tokens: 1 } },
  };
  const events = [
    { type: 'message_start', message },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    { type: 'content_block_stop', index: 0 },
    {
      type: 'message_delta',
      delta: { stop_reason, stop_sequence: null },
      usage: { output_tokens: 25 },
    },
    { type: 'message_stop' },
  ];
  const body = events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  return new Response(body.join(''), { headers: { 'Content-Type': 'text/event-stream' } });
}

test('without a key every answer is a marked example, and with one it is not', () => {
  expect(configuredModel(env).isExample).toBe(true);
  expect(configuredModel(withKey).isExample).toBe(false);
});

test('the question, its rules and the photo are sent, and what it used is counted', async () => {
  const { sent } = fakeOutside(() => streamed('{"name":"Soup"}'));
  const image = { type: 'image/jpeg' as const, data: 'AAAA' };
  const reply = await claudeModel.ask(withKey, { ...request, image });
  expect(reply).toEqual({
    answer: { name: 'Soup' },
    usage: { inputTokens: 40, outputTokens: 25 },
  });
  const [only] = sent;
  expect(sent).toHaveLength(1);
  expect(only?.url).toBe('https://api.anthropic.com/v1/messages');
  expect(only?.headers.get('authorization')).toBe(`Bearer ${KEY}`);
  const body = JSON.parse((await only?.body) ?? 'null') as { system: string; messages: unknown };
  expect(body).toMatchObject({ model: config.model, max_tokens: 500 });
  expect(body.system).toContain('Read the recipe.');
  expect(body.system).toContain('{"type":"object"}');
  expect(JSON.stringify(body)).not.toContain(KEY);
  expect(body.messages).toEqual([
    {
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' } },
        { type: 'text', text: request.input },
      ],
    },
  ]);
});

test('JSON inside a code block is read', async () => {
  fakeOutside(() => streamed('```json\n{"name":"Soup"}\n```'));
  expect((await claudeModel.ask(withKey, request)).answer).toEqual({ name: 'Soup' });
});

test.each([
  ['cut short', '{"name":"Soup"}', 'max_tokens'],
  ['refused', '{"name":"Soup"}', 'refusal'],
  ['not JSON', 'Here is your soup.', 'end_turn'],
])('an answer that is %s is no answer, and still counts what it cost', async (_, text, stop) => {
  fakeOutside(() => streamed(text, stop));
  expect(await claudeModel.ask(withKey, request)).toEqual({
    answer: undefined,
    usage: { inputTokens: 40, outputTokens: 25 },
  });
});

test('a failed request is not tried again, because the cap has not counted a second', async () => {
  let asked = 0;
  fakeOutside(() => {
    asked += 1;
    return new Response('{}', { status: 529 });
  });
  await expect(claudeModel.ask(withKey, request)).rejects.toThrow();
  expect(asked).toBe(1);
});
