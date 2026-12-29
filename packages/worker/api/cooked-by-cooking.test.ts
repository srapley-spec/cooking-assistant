/** Finishing a cook marks what was cooked in it. */
import type { CookState, Debrief } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cooking, planned, type CookedClient } from '../test/cooked.ts';
import type { PrivateClient } from '../test/private.ts';

const SIMMER = encodeURIComponent('example-soup/simmer');
const MIX = encodeURIComponent('example-roast/example-butter/mix');
const BATTER = encodeURIComponent('example-batch-puddings/batter');

let client: CookedClient;
let at: string;
beforeEach(async () => {
  client = await cooking();
  at = `/cooks/${client.cook}`;
});

afterEach(() => vi.useRealTimers());

const isUntested = (id: string, { github }: PrivateClient = client) =>
  github.json<{ untested?: true }>(`recipes/${id}.json`).untested === true;

async function nobodyHasCooked(ids: string[], { ask }: PrivateClient = client) {
  for (const id of ids) await ask('POST', `/recipes/${id}/not-cooked`);
}

test('ending a cook marks what somebody did a step of as cooked, published or not', async () => {
  await nobodyHasCooked(['example-soup', 'example-steamed-veg']);
  await client.ask('POST', `${at}/steps/${SIMMER}`, { mark: 'done' });
  expect(isUntested('example-soup')).toBe(true);
  await client.ask('POST', `${at}/finish`);
  expect([isUntested('example-soup'), isUntested('example-steamed-veg')]).toEqual([false, true]);
  expect(Object.keys(client.github.files())).not.toContain(`cooks/${client.cook}.json`);
});

test('a skipped step is not cooking, and neither is a cook with nothing marked', async () => {
  await nobodyHasCooked(['example-soup']);
  await client.ask('POST', `${at}/steps/${SIMMER}`, { mark: 'skipped' });
  await client.ask('POST', `${at}/finish`);
  expect(isUntested('example-soup')).toBe(true);
});

test('what was made the day before is marked once its meal has been cooked', async () => {
  const before = await planned();
  await nobodyHasCooked(['example-butter'], before);
  await before.ask('POST', `/plans/${before.plan}/steps/${MIX}`, { mark: 'done' });
  const meal = { plan: before.plan, mode: 'home' };
  const { id } = await before.get<{ id: string }>('POST', '/cooks', meal);
  expect(isUntested('example-butter', before)).toBe(true);
  await before.ask('POST', `/cooks/${id}/finish`);
  expect(isUntested('example-butter', before)).toBe(false);
});

test('ending a cook that was only prep marks nothing', async () => {
  const before = await planned();
  await nobodyHasCooked(['example-batch-puddings'], before);
  const block = `/plans/${before.plan}/prep/${BATTER}`;
  const { cook } = await before.get<{ cook: string }>('POST', block, { mode: 'home' });
  await before.ask('POST', `/cooks/${cook}/steps/${BATTER}`, { mark: 'done' });
  const ended = await before.get<{ cook: CookState }>('POST', `/cooks/${cook}/finish`);
  expect(ended.cook).toMatchObject({ finished: true, prepOnly: true });
  expect(isUntested('example-batch-puddings', before)).toBe(true);
});

test('a cook ends even when its recipes cannot be marked', async () => {
  await nobodyHasCooked(['example-soup']);
  await client.ask('POST', `${at}/steps/${SIMMER}`, { mark: 'done' });
  client.github.isDown = true;
  expect((await client.ask('POST', `${at}/finish`)).status).toBe(200);
  const { cook } = await client.get<Debrief>('GET', `${at}/debrief`);
  expect(cook.finished).toBe(true);
});
