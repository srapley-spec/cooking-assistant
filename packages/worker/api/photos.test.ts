/** The household's photos of food: kept privately, whole and small, and found by dish. */
import type { DishPhotos, Target } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { jpeg, segment } from '../test/jpeg.ts';

const SOUP: Target = { level: 'recipe', id: 'example-soup' };

let client: CookedClient;
beforeEach(async () => {
  client = await cooking();
});
afterEach(() => vi.useRealTimers());

const taken = { type: 'image/jpeg', data: jpeg([segment(0xe1, 'Exif: a place')]).toBase64() };
const addPhoto = (change: object = {}) =>
  client.ask('POST', '/photos', { image: taken, target: SOUP, cook: client.cook, ...change });
const photo = async () => (await addPhoto()).json<{ id: string; url: string }>();
const smaller = jpeg([segment(0xe0, 'small')]);
const small = { type: 'image/jpeg', data: smaller.toBase64() };
const photosOf = async (recipe: string) => {
  const { photos } = await client.get<{ photos: DishPhotos }>('GET', '/library');
  return photos[recipe]?.map(({ id }) => id);
};
const pictureAt = async (path: string) =>
  new Uint8Array(await (await client.ask('GET', path)).arrayBuffer());

test('a photo is stored without where it was taken, and can be removed', async () => {
  const { id, url } = await photo();
  const image = await client.ask('GET', `/photos/${id}`);
  expect(url).toBe(`/api/v1/photos/${id}`);
  expect(image.headers.get('Content-Type')).toBe('image/jpeg');
  expect(new Uint8Array(await image.arrayBuffer())).toEqual(jpeg());
  expect((await client.ask('DELETE', `/photos/${id}`)).status).toBe(204);
  expect((await client.ask('GET', `/photos/${id}`)).status).toBe(404);
});

test('a photo has a small copy, which loses where it was taken and goes when the photo does', async () => {
  const tagged = jpeg([segment(0xe0, 'small'), segment(0xe1, 'Exif: a place')]);
  const added = await addPhoto({ small: { ...small, data: tagged.toBase64() } });
  const { id } = await added.json<{ id: string }>();
  expect(await pictureAt(`/photos/${id}`)).toEqual(jpeg());
  expect(await pictureAt(`/photos/${id}?size=small`)).toEqual(smaller);
  await client.ask('DELETE', `/photos/${id}`);
  expect((await client.ask('GET', `/photos/${id}?size=small`)).status).toBe(404);
});

test('a photo saved with no small copy is given whole where a small one is asked for', async () => {
  const { id } = await photo();
  expect(await pictureAt(`/photos/${id}?size=small`)).toEqual(jpeg());
});

test('only the device that asked may keep a photo, and only for its own sign-in', async () => {
  const { id } = await photo();
  const { headers } = await client.ask('GET', `/photos/${id}`);
  expect(headers.get('Cache-Control')).toMatch(/^private, max-age=\d+, immutable$/);
  expect(headers.get('Vary')).toBe('Authorization');
  const gone = await client.ask('GET', '/photos/none');
  expect(gone.headers.get('Cache-Control')).toBe('no-store');
});

test('the library has every photo of a dish, newest first, from its card or after a meal', async () => {
  expect(await photosOf(SOUP.id)).toBeUndefined();
  const { id: afterMeal } = await photo();
  await addPhoto({ target: { level: 'step', id: 'example-soup/simmer' } });
  // What a photo is of can share an id with a recipe and still not be the dish as a whole.
  await addPhoto({ cook: undefined, target: { level: 'menu', id: SOUP.id } });
  const fromCard = await (await addPhoto({ cook: undefined, small })).json<{ id: string }>();
  expect(await photosOf(SOUP.id)).toEqual([fromCard.id, afterMeal]);
  await client.ask('DELETE', `/photos/${fromCard.id}`);
  expect(await photosOf(SOUP.id)).toEqual([afterMeal]);
});

test('a photo added from a card is never in what is committed', async () => {
  const added = await addPhoto({ cook: undefined, small });
  const { id } = await added.json<{ id: string }>();
  await client.ask('PUT', '/recipes/example-soup/filing', {
    typeOfMeal: ['Lunch'],
    timeOfYear: [],
  });
  expect(client.github.text('recipes/example-soup.json')).not.toContain(id);
  expect(Object.keys(client.github.files()).filter((path) => path.startsWith('photos/'))).toEqual(
    [],
  );
});

test.each([
  ['a small copy that is not a photo', { small: { ...small, data: btoa('hello') } }, 422],
  ['a small copy that is not small', { small: { ...small, data: 'A'.repeat(100_004) } }, 422],
  ['something that is not a photo', { image: { ...taken, data: btoa('hello') } }, 422],
  ['a photo of something not cooked', { target: { level: 'recipe', id: 'none' } }, 422],
  ['a photo of no cook', { cook: 'none' }, 404],
])('%s is refused', async (_, change, status) => {
  expect((await addPhoto(change)).status).toBe(status);
});

test('a photo too large to store is refused before it is read', async () => {
  const data = 'A'.repeat(1_600_000);
  const response = await addPhoto({ image: { ...taken, data } });
  expect(response.status).toBe(422);
  expect(await response.text()).toContain('too much to send');
});
