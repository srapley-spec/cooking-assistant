/** Finishing a cook marks what was cooked in it. */
import type { Debrief } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import { cooking, type CookedClient } from '../test/cooked.ts';

const SIMMER = encodeURIComponent('example-soup/simmer');

let client: CookedClient;
let at: string;
beforeEach(async () => {
  client = await cooking();
  at = `/cooks/${client.cook}`;
});

const isUntested = (id: string) =>
  client.github.json<{ untested?: true }>(`recipes/${id}.json`).untested === true;

async function nobodyHasCooked(...ids: string[]) {
  for (const id of ids) await client.ask('POST', `/recipes/${id}/not-cooked`);
}

test('ending a cook marks what somebody did a step of as cooked, published or not', async () => {
  await nobodyHasCooked('example-soup', 'example-steamed-veg');
  await client.ask('POST', `${at}/steps/${SIMMER}`, { mark: 'done' });
  expect(isUntested('example-soup')).toBe(true);
  await client.ask('POST', `${at}/finish`);
  expect([isUntested('example-soup'), isUntested('example-steamed-veg')]).toEqual([false, true]);
  expect(Object.keys(client.github.files())).not.toContain(`cooks/${client.cook}.json`);
});

test('a skipped step is not cooking, and neither is a cook with nothing marked', async () => {
  await nobodyHasCooked('example-soup');
  await client.ask('POST', `${at}/steps/${SIMMER}`, { mark: 'skipped' });
  await client.ask('POST', `${at}/finish`);
  expect(isUntested('example-soup')).toBe(true);
});

test('a cook ends even when its recipes cannot be marked', async () => {
  await nobodyHasCooked('example-soup');
  await client.ask('POST', `${at}/steps/${SIMMER}`, { mark: 'done' });
  client.github.isDown = true;
  expect((await client.ask('POST', `${at}/finish`)).status).toBe(200);
  const { cook } = await client.get<Debrief>('GET', `${at}/debrief`);
  expect(cook.finished).toBe(true);
});
