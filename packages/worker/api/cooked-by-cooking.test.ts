/** Ending a cook marks what was cooked in it, and nothing about that is public. */
import type { CookState } from '@cooking-assistant/core';
import { env } from 'cloudflare:workers';
import { afterEach, expect, test, vi } from 'vitest';
import { cooking, planned } from '../test/cooked.ts';
import { allCooked, notCooked, type PrivateClient } from '../test/private.ts';

const SIMMER = encodeURIComponent('example-soup/simmer');
const MIX = encodeURIComponent('example-roast/example-butter/mix');
const BATTER = encodeURIComponent('example-batch-puddings/batter');

afterEach(() => vi.useRealTimers());

/** These, and no others. */
async function nobodyHasCooked({ ask }: PrivateClient, ...ids: string[]) {
  await allCooked();
  for (const id of ids) await ask('POST', `/recipes/${id}/not-cooked`);
}

test('what somebody did a step of is marked, published or not, and nothing is public', async () => {
  const client = await cooking();
  const at = `/cooks/${client.cook}`;
  await nobodyHasCooked(client, 'example-soup', 'example-steamed-veg');
  const { head } = client.github;
  await client.ask('POST', `${at}/steps/${SIMMER}`, { mark: 'done' });
  expect(await notCooked(client)).toContain('example-soup');
  await client.ask('POST', `${at}/finish`);
  expect(await notCooked(client)).toEqual(['example-steamed-veg']);
  expect(client.github.head).toBe(head);
});

test('a skipped step is not cooking', async () => {
  const client = await cooking();
  await nobodyHasCooked(client, 'example-soup');
  await client.ask('POST', `/cooks/${client.cook}/steps/${SIMMER}`, { mark: 'skipped' });
  await client.ask('POST', `/cooks/${client.cook}/finish`);
  expect(await notCooked(client)).toEqual(['example-soup']);
});

test('what was made the day before is marked once its meal has been cooked', async () => {
  const client = await planned();
  await nobodyHasCooked(client, 'example-butter');
  await client.ask('POST', `/plans/${client.plan}/steps/${MIX}`, { mark: 'done' });
  const meal = { plan: client.plan, mode: 'home' };
  const { id } = await client.get<{ id: string }>('POST', '/cooks', meal);
  expect(await notCooked(client)).toEqual(['example-butter']);
  await client.ask('POST', `/cooks/${id}/finish`);
  expect(await notCooked(client)).toEqual([]);
});

test('ending a cook that was only prep marks nothing', async () => {
  const client = await planned();
  await nobodyHasCooked(client, 'example-batch-puddings');
  const block = `/plans/${client.plan}/prep/${BATTER}`;
  const { cook } = await client.get<{ cook: string }>('POST', block, { mode: 'home' });
  await client.ask('POST', `/cooks/${cook}/steps/${BATTER}`, { mark: 'done' });
  const ended = await client.get<{ cook: CookState }>('POST', `/cooks/${cook}/finish`);
  expect(ended.cook).toMatchObject({ finished: true, prepOnly: true });
  expect(await notCooked(client)).toEqual(['example-batch-puddings']);
});

test('a cook ends even when what was cooked cannot be marked', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const client = await cooking();
  await client.ask('POST', `/cooks/${client.cook}/steps/${SIMMER}`, { mark: 'done' });
  await env.DB.exec('DROP TABLE cooked');
  expect((await client.ask('POST', `/cooks/${client.cook}/finish`)).status).toBe(200);
  expect(warn).toHaveBeenCalledOnce();
});
