import type { Debrief, DishPhotos } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { freshStore } from '../test/app.ts';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { jpeg, segment } from '../test/jpeg.ts';
import config from '../config/assistant.json';
import { allCooked, newPlan, notCooked } from '../test/private.ts';
import { assistantsPage, connect, use, wordsOf } from '../test/voice.ts';

const SOUP = { level: 'recipe', id: 'example-soup' } as const;
const SIMMER = encodeURIComponent('example-soup/simmer');
const soupOnly = {
  ...{ courses: newPlan.courses.slice(0, 1), choices: {}, adaptations: [] },
};
/** A whole JPEG that is a little longer than this many letters of base64. */
const pictureOf = (letters: number) =>
  jpeg(
    Array.from({ length: Math.ceil(letters / 80_000) }, () => segment(0xe0, 'x'.repeat(60_000))),
  ).toBase64();
const taken = jpeg([segment(0xe1, 'Exif: a place')]).toBase64();

let client: CookedClient;
let token: string;
async function cook(change: Parameters<typeof cooking>[0] = {}) {
  client = await cooking(change);
  client.github.elsewhere = assistantsPage;
  token = await connect();
}
beforeEach(() => cook());
afterEach(() => vi.useRealTimers());

const tell = (name: string, args: object = {}) => use(token, name, args);
const debrief = () => client.get<Debrief>('GET', `/cooks/${client.cook}/debrief`);

test('a photo is kept with the cook, without where it was taken, and is the picture of its dish', async () => {
  const said = await tell('add_photo', { content: taken, target: SOUP, caption: 'In the bowl' });
  expect(wordsOf(said)).toBe('The photo is in the app now.');
  const { id } = JSON.parse(wordsOf(said, 1)) as { id: string };
  expect((await debrief()).photos).toMatchObject([
    { id, target: SOUP, cook: client.cook, caption: 'In the bowl' },
  ]);
  const image = await client.ask('GET', `/photos/${id}`);
  expect(new Uint8Array(await image.arrayBuffer())).toEqual(jpeg());
  const { photos } = await client.get<{ photos: DishPhotos }>('GET', '/library');
  expect(photos[SOUP.id]?.map((one) => one.id)).toEqual([id]);
});

test('a photo nobody says the subject of is of the only dish, also after the cook has ended', async () => {
  await cook(soupOnly);
  await tell('end_cook');
  expect((await tell('add_photo', { content: taken })).result.isError).toBeFalsy();
  expect((await debrief()).photos).toMatchObject([{ target: SOUP, cook: client.cook }]);
});

test('a photo may be as large as one sent from the app', async () => {
  const large = jpeg(Array.from({ length: 12 }, () => segment(0xe0, 'x'.repeat(60_000))));
  const said = await tell('add_photo', { content: large.toBase64(), target: SOUP });
  const { id } = JSON.parse(wordsOf(said, 1)) as { id: string };
  const image = await client.ask('GET', `/photos/${id}`);
  expect((await image.arrayBuffer()).byteLength).toBe(large.length);
});

test('with several dishes, somebody has to say which one the photo is of', async () => {
  const said = await tell('add_photo', { content: taken });
  expect(said.result.isError).toBe(true);
  expect(wordsOf(said)).toBe('Say which dish the photo is of.');
  expect((await debrief()).photos).toEqual([]);
});

test.each([
  ['not base64', { content: 'not a photo!', target: SOUP }],
  ['too long', { content: pictureOf(config.maxImageCharacters), target: SOUP }],
  ['not a JPEG', { content: btoa('GIF89a'), target: SOUP }],
  ['of something else', { content: taken, target: { level: 'recipe', id: 'none' } }],
])('a photo that is %s is refused and not kept', async (_, args) => {
  expect((await tell('add_photo', args)).result.isError).toBe(true);
  expect((await debrief()).photos).toEqual([]);
});

test('ending the cook ends it for everybody, marks what was cooked, and publishes nothing', async () => {
  await allCooked();
  for (const id of [SOUP.id, 'example-steamed-veg']) {
    await client.ask('POST', `/recipes/${id}/not-cooked`);
  }
  const { head } = client.github;
  await client.ask('POST', `/cooks/${client.cook}/steps/${SIMMER}`, { mark: 'done' });
  const said = await tell('end_cook');
  expect(wordsOf(said)).toBe('The cook has ended, and its record is in the app.');
  expect(JSON.parse(wordsOf(said, 1))).toEqual({ id: client.cook });
  expect((await client.ask('GET', '/cooks/active')).status).toBe(204);
  expect((await debrief()).cook).toMatchObject({ finished: true, published: false });
  expect(await notCooked(client)).toEqual(['example-steamed-veg']);
  expect(client.github.head).toBe(head);
});

test('with nothing being cooked there is nothing to end', async () => {
  await tell('end_cook');
  expect(wordsOf(await tell('end_cook'))).toBe('Nothing is being cooked at the moment.');
});

test('with nothing cooked yet there is nothing to add a photo to', async () => {
  await freshStore();
  const said = await tell('add_photo', { content: taken });
  expect(wordsOf(said)).toBe('Nothing has been cooked yet.');
});
