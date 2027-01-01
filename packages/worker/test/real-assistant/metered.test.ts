import { env } from 'cloudflare:workers';
import { afterEach, expect, test, vi } from 'vitest';
import type { ModelRequest } from '../../assistant/model.ts';
import { scriptedModel } from '../model.ts';
import { metered, STOPPED_BY_CAP } from './metered.ts';

const request = {
  ...{ job: 'invent', instructions: 'abc', input: 'de', images: [], answerSchema: {} },
  ...{ maxOutputTokens: 100, effort: 'low' },
} as ModelRequest;

afterEach(() => vi.unstubAllGlobals());

function meterThatSays(ok: boolean) {
  const asked: { url: string; body: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', (url: string, { body }: { body: string }) => {
    asked.push({ url, body: JSON.parse(body) as Record<string, unknown> });
    return Promise.resolve(new Response(null, { status: ok ? 200 : 402 }));
  });
  return asked;
}

test('a call the meter allows is made, and what it used is reported', async () => {
  const asked = meterThatSays(true);
  const inner = scriptedModel('an answer');
  const reply = await metered('http://meter.test', inner).ask(env, request);
  expect(reply.answer).toBe('an answer');
  expect(asked.map(({ url }) => url)).toEqual(['http://meter.test/may', 'http://meter.test/used']);
  // "abc", "de" and "{}" are 7 characters.
  expect(asked[0]?.body).toMatchObject({ inputCharacters: 7, maxOutputTokens: 100 });
  expect(asked[1]?.body).toMatchObject({ id: asked[0]?.body.id, inputTokens: 10, outputTokens: 5 });
});

test('a call the meter refuses is never made', async () => {
  meterThatSays(false);
  const inner = scriptedModel('an answer');
  await expect(metered('http://meter.test', inner).ask(env, request)).rejects.toThrow(
    STOPPED_BY_CAP,
  );
  expect(inner.asked).toEqual([]);
});
