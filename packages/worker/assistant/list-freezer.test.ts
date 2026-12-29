/** What is read at the freezer: a list to check, never something saved. */
import { env } from 'cloudflare:workers';
import type { FreezerContents, ReadFrozenThing } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { scriptedModel, toldTo, type ScriptedModel } from '../test/model.ts';
import { startClock } from '../test/clock.ts';
import { privateClient, type PrivateClient } from '../test/private.ts';
import { jpeg } from '../test/jpeg.ts';
import { runJob } from './run.ts';

const JPEG = { type: 'image/jpeg' as const, data: jpeg().toBase64() };

let client: PrivateClient;
let today: string;
beforeEach(async () => {
  client = await privateClient();
  startClock();
  today = new Date().toISOString().slice(0, 10);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.useRealTimers());

const peas: ReadFrozenThing = {
  name: 'Peas',
  amount: { quantity: 1, unit: 'big bag' },
  kind: 'fruit-and-vegetables',
  frozen: null,
  bestBefore: null,
  unsure: false,
  check: null,
};
const read = (model: ScriptedModel, asked: { text: string; images?: (typeof JPEG)[] }) =>
  runJob(env, model, { job: 'list-freezer', images: [], ...asked }, 'sam');
const say = (model: ScriptedModel, text = 'Big bag of peas.') => read(model, { text });
const REFUSED = { code: 'unavailable' };

test('what was said comes back as a list, and nothing is saved', async () => {
  const model = scriptedModel({ things: [peas] });
  expect(await say(model)).toEqual({ frozen: [peas] });
  expect(toldTo(model)).toMatchObject({ person: 'Big bag of peas.', facts: { today } });
  expect((await client.get<FreezerContents>('GET', '/private/freezer')).things).toEqual([]);
});

test('a photo is enough on its own, and nothing at all is not', async () => {
  const model = scriptedModel({ things: [peas] });
  await read(model, { text: '', images: [JPEG] });
  expect(model.asked[0]?.images).toHaveLength(1);
  await expect(say(model, '')).rejects.toMatchObject({ code: 'invalid' });
  expect(model.asked).toHaveLength(1);
});

test('a day that has not come yet is sent back to be read again', async () => {
  const wrong = { ...peas, frozen: { from: today, to: '2999-01-01' } };
  const right = { ...peas, frozen: { from: today, to: today } };
  const model = scriptedModel({ things: [wrong] }, { things: [right] });
  expect(await say(model)).toEqual({ frozen: [right] });
  expect(toldTo(model, 1).lastAnswerWasRefusedBecause?.[0]?.path).toBe('things/0/frozen/to');
});

test.each([
  ['a kind nobody knows', { kind: 'toString' }],
  ['days the wrong way round', { frozen: { from: '2020-02-02', to: '2020-02-01' } }],
  ['no name', { name: '' }],
])('an answer with %s is never passed on', async (_, wrong) => {
  const bad = { things: [{ ...peas, ...wrong }] };
  await expect(say(scriptedModel(bad, bad))).rejects.toMatchObject(REFUSED);
});
