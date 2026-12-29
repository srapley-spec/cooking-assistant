import { env } from 'cloudflare:workers';
import { expect, test, vi } from 'vitest';
import { configuredModel, type ModelRequest } from '../assistant/model.ts';
import config from '../config/assistant.json';
import { fakeOutside } from '../test/app.ts';
import { NotStarted } from '../assistant/not-started.ts';
import { claudeModel } from './claude.ts';

const KEY = 'invented-model-key-for-tests';
const withKey = { ...env, MODEL_API_KEY: KEY };
const request: ModelRequest = {
  job: 'capture',
  instructions: 'Read the recipe.',
  input: '{"person":"Soup"}',
  images: [],
  answerSchema: { type: 'object' },
  maxOutputTokens: 500,
  effort: 'low',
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

test('the question, its rules and the photos in order are sent, and what it used is counted', async () => {
  const { sent } = fakeOutside(() => streamed('{"name":"Soup"}'));
  const images = ['AAAA', 'BBBB'].map((data) => ({ type: 'image/jpeg' as const, data }));
  const reply = await claudeModel.ask(withKey, { ...request, images });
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
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'BBBB' } },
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

test.each([401, 429, 529])(
  'a request refused with %i is not tried again, and cost nothing',
  async (status) => {
    let asked = 0;
    fakeOutside(() => {
      asked += 1;
      return new Response('{}', { status });
    });
    await expect(claudeModel.ask(withKey, request)).rejects.toThrow(NotStarted);
    expect(asked).toBe(1);
  },
);

/** Sends the first part of an answer, and then nothing more. */
const stalled = (part: string) =>
  new Response(
    new ReadableStream({ start: (stream) => stream.enqueue(new TextEncoder().encode(part)) }),
    { headers: { 'Content-Type': 'text/event-stream' } },
  );

test('an answer that opens and then stalls is stopped, and may have cost something', async () => {
  const wait = AbortSignal.timeout.bind(AbortSignal);
  const limit = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => wait(50));
  fakeOutside(() => stalled('event: ping\ndata: {"type":"ping"}\n\n'));
  const thrown: unknown = await claudeModel.ask(withKey, request).catch((error: unknown) => error);
  expect(thrown).toBeInstanceOf(Error);
  expect(thrown).not.toBeInstanceOf(NotStarted);
  expect(limit).toHaveBeenCalledWith(config.timeoutSeconds * 1000);
});

test('an answer that breaks off may have cost something', async () => {
  const error = { type: 'error', error: { type: 'overloaded_error', message: 'Busy' } };
  const body = `event: error\ndata: ${JSON.stringify(error)}\n\n`;
  fakeOutside(() => new Response(body, { headers: { 'Content-Type': 'text/event-stream' } }));
  await expect(claudeModel.ask(withKey, request)).rejects.not.toBeInstanceOf(NotStarted);
});
