/** Keeping a cook or deleting it, and the household's own list of what it has cooked. */
import type { Feedback, MealPlace, RecordPreview, SavedCook } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { allCooked, notCooked } from '../test/private.ts';

let client: CookedClient;
let at: string;
beforeEach(async () => {
  client = await cooking();
  at = `/cooks/${client.cook}`;
});
afterEach(() => vi.useRealTimers());

const saved = async () =>
  (await client.get<{ cooks: SavedCook[] }>('GET', '/cooks/saved')).cooks.map(({ id }) => id);
const active = async () => (await client.ask('GET', '/cooks/active')).status;
const stateOfMeal = async () =>
  (await client.get<MealPlace>('GET', `/plans/${client.plan}/meal`)).cook?.state ?? null;

test('a cook that is ended is saved at once, with its name and day, and nothing is published', async () => {
  expect(await saved()).toEqual([]);
  await client.ask('POST', `${at}/finish`);
  const { cooks } = await client.get<{ cooks: SavedCook[] }>('GET', '/cooks/saved');
  expect(cooks).toMatchObject([{ id: client.cook, date: '2031-01-05' }]);
  expect(cooks[0]?.name).toBeTruthy();
  expect(Date.parse(cooks[0]?.finishedAt ?? '')).not.toBeNaN();
  expect((await client.get<{ cooks: unknown[] }>('GET', '/cooks/unpublished')).cooks).toHaveLength(
    1,
  );
});

test('saved cooks are listed newest first', async () => {
  await client.ask('POST', `${at}/finish`);
  vi.setSystemTime(Date.now() + 60_000);
  const { plan } = client;
  const { id } = await client.get<{ id: string }>('POST', '/cooks', { plan, mode: 'home' });
  await client.ask('POST', `/cooks/${id}/finish`);
  expect(await saved()).toEqual([id, client.cook]);
});

test('deleting a cook that is still going ends it, keeps nothing and marks nothing as cooked', async () => {
  const before = await notCooked(client);
  expect((await client.ask('DELETE', at)).status).toBe(204);
  expect(await active()).toBe(204);
  expect(await saved()).toEqual([]);
  expect(await notCooked(client)).toEqual(before);
  expect(await stateOfMeal()).toBeNull();
  expect((await client.ask('GET', `${at}/debrief`)).status).toBe(404);
});

test('a saved cook can be deleted later, and is then in no list', async () => {
  await client.ask('POST', `${at}/finish`);
  expect((await client.ask('DELETE', at)).status).toBe(204);
  expect(await saved()).toEqual([]);
  expect((await client.get<{ cooks: unknown[] }>('GET', '/cooks/unpublished')).cooks).toEqual([]);
  expect((await client.ask('GET', `${at}/debrief`)).status).toBe(404);
});

test('a deleted cook can be put back, as it was', async () => {
  await client.ask('POST', `${at}/finish`);
  await client.ask('DELETE', at);
  expect((await client.ask('POST', `${at}/restore`)).status).toBe(204);
  expect(await saved()).toEqual([client.cook]);
  expect(await stateOfMeal()).toBe('finished');
  expect((await client.ask('GET', `${at}/debrief`)).status).toBe(200);
});

test('deleting twice is the same as once, and only a deleted cook can be put back', async () => {
  expect((await client.ask('POST', `${at}/restore`)).status).toBe(409);
  await client.ask('DELETE', at);
  expect((await client.ask('DELETE', at)).status).toBe(204);
  expect((await client.ask('POST', `${at}/restore`)).status).toBe(204);
  expect((await client.ask('POST', `${at}/restore`)).status).toBe(409);
});

test('a cook nobody started can be neither deleted nor put back', async () => {
  expect((await client.ask('DELETE', '/cooks/no-such-cook')).status).toBe(404);
  expect((await client.ask('POST', '/cooks/no-such-cook/restore')).status).toBe(404);
});

test('another meal can start once the one under way is deleted', async () => {
  await client.ask('DELETE', at);
  const again = await client.ask('POST', '/cooks', { plan: client.plan, mode: 'home' });
  expect(again.status).toBe(201);
});

test('a cook with a public record cannot be deleted', async () => {
  await client.ask('POST', `${at}/finish`);
  const seen = await client.get<RecordPreview>('GET', `${at}/record-preview`);
  const agreed = { notes: false, feedback: false, photos: [], fingerprint: seen.fingerprint };
  expect((await client.ask('POST', `${at}/publish`, agreed)).status).toBe(201);
  expect((await client.ask('DELETE', at)).status).toBe(409);
  expect(await saved()).toEqual([client.cook]);
});

const SIMMER = encodeURIComponent('example-soup/simmer');
const SOUP = { level: 'recipe', id: 'example-soup' };
const soupStillToCook = async () => (await notCooked(client)).includes('example-soup');

test('Undo after deleting leaves what Save would have: what was cooked is marked as cooked', async () => {
  await allCooked();
  await client.ask('POST', '/recipes/example-soup/not-cooked');
  await client.ask('POST', `${at}/steps/${SIMMER}`, { mark: 'done' });
  await client.ask('DELETE', at);
  expect(await soupStillToCook()).toBe(true);
  await client.ask('POST', `${at}/restore`);
  expect(await soupStillToCook()).toBe(false);
  expect(await saved()).toEqual([client.cook]);
});

test('a deleted cook cannot be looked at, published or ended again', async () => {
  await allCooked();
  await client.ask('POST', '/recipes/example-soup/not-cooked');
  await client.ask('POST', `${at}/steps/${SIMMER}`, { mark: 'done' });
  const { head } = client.github;
  await client.ask('DELETE', at);
  expect((await client.ask('GET', `${at}/record-preview`)).status).toBe(404);
  const agreed = { notes: false, feedback: false, photos: [], fingerprint: 'any' };
  expect((await client.ask('POST', `${at}/publish`, agreed)).status).toBe(404);
  expect((await client.ask('POST', `${at}/finish`, {})).status).toBe(404);
  expect(await soupStillToCook()).toBe(true);
  expect(client.github.head).toBe(head);
});

test('what was said in a deleted cook counts for nothing, until the cook is put back', async () => {
  const said = async () => {
    const query = new URLSearchParams(SOUP);
    const { feedback } = await client.get<{ feedback: Feedback[] }>(
      'GET',
      `/feedback?${query.toString()}`,
    );
    return feedback.map(({ text }) => text);
  };
  await client.ask('POST', `${at}/feedback`, {
    text: 'Too salty.',
    target: SOUP,
    verdict: 'change',
  });
  expect(await said()).toEqual(['Too salty.']);
  await client.ask('DELETE', at);
  expect(await said()).toEqual([]);
  await client.ask('POST', `${at}/restore`);
  expect(await said()).toEqual(['Too salty.']);
});
