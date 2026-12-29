/** Marking a recipe as cooked, and taking that back. All of it is private. */
import type { Recipe } from '@cooking-assistant/core';
import { env } from 'cloudflare:workers';
import { beforeEach, expect, test } from 'vitest';
import { cook as lunch, recipes } from '../../../tests/fixtures/index.ts';
import { allCooked, notCooked, privateClient, type PrivateClient } from '../test/private.ts';

const ROAST = 'example-roast';
const BUTTER = 'example-butter';
const SOUP = 'example-soup';

let client: PrivateClient;
beforeEach(async () => {
  client = await privateClient();
  await allCooked();
});

const ask = async (path: string, body?: unknown) =>
  (await client.ask('POST', `/recipes/${path}`, body)).status;
const stored = (id: string) => client.github.json<Recipe>(`recipes/${id}.json`);
/** As things were before the marks were private: nothing is known here, only what these files say. */
async function before(files: Record<string, object>) {
  const written = Object.entries(files).map(([path, file]) => [path, JSON.stringify(file)]);
  await client.github.commitElsewhere(Object.fromEntries(written) as Record<string, string>);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM cooked'),
    env.DB.prepare('DELETE FROM data_head'),
  ]);
}
const record = { [`cooks/${lunch.id}.json`]: lunch };
const untestedSoup = { [`recipes/${SOUP}.json`]: { ...recipes[SOUP], untested: true } };

test('a recipe can be marked either way, and nothing about it is public', async () => {
  const { head } = client.github;
  expect(await ask(`${SOUP}/not-cooked`)).toBe(204);
  expect(await notCooked(client)).toEqual([SOUP]);
  expect(await ask(`${SOUP}/cooked`)).toBe(204);
  expect(await notCooked(client)).toEqual([]);
  expect(client.github.head).toBe(head);
});

test('undoing puts back what was marked, and leaves a part cooked before as it was', async () => {
  await ask(`${ROAST}/not-cooked`);
  await ask(`${ROAST}/cooked`);
  await ask(`${ROAST}/not-cooked`, { recipes: [ROAST] });
  expect(await notCooked(client)).toEqual([ROAST]);
  await ask(`${ROAST}/not-cooked`, { recipes: [ROAST, BUTTER] });
  expect((await notCooked(client)).toSorted()).toEqual([BUTTER, ROAST]);
  await ask(`${ROAST}/cooked`);
  expect(await notCooked(client)).toEqual([]);
});

test('a recipe that is not in this one is refused, and nothing is changed', async () => {
  expect(await ask(`${ROAST}/not-cooked`, { recipes: [SOUP] })).toBe(422);
  expect(await notCooked(client)).toEqual([]);
});

test('a recipe somebody writes starts as not cooked yet, which its public file does not say', async () => {
  const pie = { ...recipes[SOUP], id: 'new-pie', name: 'New pie' };
  await client.ask('POST', '/recipes', { ...pie, untested: true });
  expect(await notCooked(client)).toEqual(['new-pie']);
  expect(stored('new-pie')).toEqual(pie);
});

test('changing a recipe keeps its mark, whatever is sent', async () => {
  const change = (untested?: true) =>
    client.ask('PUT', `/recipes/${SOUP}`, {
      ...recipes[SOUP],
      serves: 9,
      ...(untested && { untested }),
    });
  await change(true);
  expect(await notCooked(client)).toEqual([]);
  await ask(`${SOUP}/not-cooked`);
  await change();
  expect(await notCooked(client)).toEqual([SOUP]);
});

test('a mark made in public before still counts, and the next save takes it out of the file', async () => {
  await before({ ...record, ...untestedSoup });
  expect(await notCooked(client)).toContain(SOUP);
  await client.ask('PUT', `/recipes/${SOUP}/filing`, { typeOfMeal: ['Lunch'], timeOfYear: [] });
  expect(stored(SOUP)).not.toHaveProperty('untested');
  expect(await notCooked(client)).toContain(SOUP);
});

test('one marked in public before can be marked as cooked', async () => {
  await before(untestedSoup);
  await ask(`${SOUP}/cooked`);
  expect(await notCooked(client)).not.toContain(SOUP);
});

test('one saved before the marks has been cooked only if a meal written up has it', async () => {
  const broken = { steps: [{ text: 'No id.' }, { id: 7 }, 'words', null] };
  await before({ ...record, 'cooks/broken.json': broken, 'cooks/empty.json': {} });
  const others = Object.keys(recipes).filter((id) => id !== SOUP);
  expect((await notCooked(client)).toSorted()).toEqual(others.toSorted());
  // Saving either keeps what was known of it.
  const filing = { typeOfMeal: ['Lunch'], timeOfYear: [] };
  await client.ask('PUT', `/recipes/${SOUP}/filing`, filing);
  await client.ask('PUT', `/recipes/${ROAST}/filing`, filing);
  expect((await notCooked(client)).toSorted()).toEqual(others.toSorted());
});

test('a step that was skipped does not say its recipe was cooked', async () => {
  const steps = lunch.steps.map((step) => ({ ...step, status: 'skipped' }));
  await before({ [`cooks/${lunch.id}.json`]: { ...lunch, steps } });
  expect(await notCooked(client)).toContain(SOUP);
});

test('one marked while it is being saved keeps that mark', async () => {
  await before({});
  client.github.beforeMove = async () => {
    await ask(`${SOUP}/cooked`);
  };
  await client.ask('PUT', `/recipes/${SOUP}/filing`, { typeOfMeal: ['Lunch'], timeOfYear: [] });
  expect(stored(SOUP).typeOfMeal).toEqual(['Lunch']);
  expect(await notCooked(client)).not.toContain(SOUP);
});
