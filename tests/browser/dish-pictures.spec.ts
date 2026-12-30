/** The picture of a dish: a coloured tile until the household has a photo of its own. */
import type { DishPhotos, Draft, StoredPhoto } from '@cooking-assistant/core';
import { expect, test, type Page } from '@playwright/test';
import { recipes } from '../fixtures/index.ts';
import { cards } from './cards.ts';
import {
  agreed,
  isJpeg,
  OTHER_PHOTO,
  PHOTO,
  signedInWith,
  signedOutWith,
  type ContractWorker,
} from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const ID = 'example-soup';
const NAME = recipes[ID]?.name ?? '';
const MINE = agreed<{ photos: Record<string, [StoredPhoto]> }>('library-with-photos').photos[
  ID
]?.[0];
if (!MINE) throw new Error('The agreed library has no photo of the soup');
const OLDER: StoredPhoto = {
  ...{ id: 'photo-0', url: '/api/v1/photos/photo-0' },
  small: '/api/v1/photos/photo-0?size=small',
};

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const picture = (page: Page) => page.getByRole('img', { name: `Photo of ${NAME}` });
const adder = (page: Page) => page.getByLabel('Add a photo of the dish');
const row = (page: Page) => page.getByRole('link', { name: new RegExp(`^${NAME}`) }).first();

/** Signed in, with these photos kept. Each picture is a real one, so that it can be drawn. */
async function withPhotos(page: Page, photos: DishPhotos): Promise<ContractWorker> {
  const worker = await signedInWith(page);
  worker.answer('library-read', {
    status: 200,
    // Changed since the site was built, so it opens inside Recipes on a phone too.
    body: { v: 1, recipes: { [ID]: { ...recipes[ID], serves: 7 } }, menus: {}, photos },
  });
  await page.route('**/api/v1/photos/*', (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const isOlder = route.request().url().includes(OLDER.id);
    const { buffer, mimeType } = isOlder ? OTHER_PHOTO : PHOTO;
    return route.fulfill({ body: buffer, contentType: mimeType });
  });
  return worker;
}

const open = (page: Page) => page.goto(`/recipes/?open=${ID}`);

test('a photo is added from the recipe, with a small copy, and is its picture at once', async ({
  page,
}) => {
  const worker = await withPhotos(page, {});
  await open(page);
  await expect(page.getByText(/^Food, not people/)).toBeVisible();
  await expectSoundScreen(page);
  await adder(page).setInputFiles(PHOTO);
  await expect(picture(page)).toBeVisible();
  const [sent] = worker.sentTo('POST', '/photos') as [
    { image: { type: string; data: string }; small: { type: string; data: string } },
  ];
  expect(sent).toMatchObject({ target: { level: 'recipe', id: ID } });
  expect(sent).not.toHaveProperty('cook');
  expect([sent.image, sent.small].every(isJpeg)).toBe(true);
  await expectSoundScreen(page);
});

test('a newer photo takes the place of the one there at once', async ({ page }) => {
  await withPhotos(page, { [ID]: [OLDER] });
  await open(page);
  await expect(picture(page)).toHaveJSProperty('naturalHeight', 2);
  await button(page, 'Change photo').click();
  await page.getByLabel('Add a newer photo').setInputFiles(PHOTO);
  await expect(picture(page)).toHaveJSProperty('naturalHeight', 1);
});

test('nothing says a photo is private, or gone for good, that a meal may have made public', async ({
  page,
}) => {
  await withPhotos(page, { [ID]: [MINE] });
  await open(page);
  await button(page, 'Change photo').click();
  await expect(page.getByText('Only people signed in can see a photo added here.')).toBeVisible();
  await expect(page.getByText('Only people signed in can see it.')).toHaveCount(0);
  await button(page, 'Delete this photo').click();
  await expect(page.getByText('the public copy stays')).toBeVisible();
});

test('if it cannot be saved it says so, and there is no picture', async ({ page }) => {
  const worker = await withPhotos(page, {});
  worker.answer('photos-add-with-small', {
    status: 503,
    body: agreed('drafts-confirm', 'unavailable'),
  });
  await open(page);
  await adder(page).setInputFiles(PHOTO);
  await expect(page.getByText('Something went wrong')).toBeVisible();
  await expect(adder(page)).toBeEnabled();
  await expect(picture(page)).toHaveCount(0);
});

test('deleting a photo takes a second tap, and brings back the one before it', async ({ page }) => {
  const worker = await withPhotos(page, { [ID]: [MINE, OLDER] });
  await open(page);
  await button(page, 'Change photo').click();
  await button(page, 'Delete this photo').click();
  await expectSoundScreen(page);
  expect(worker.sentTo('DELETE', `/photos/${MINE.id}`)).toHaveLength(0);
  await button(page, 'Delete it').click();
  await expect(button(page, 'Delete it')).toHaveCount(0);
  expect(worker.sentTo('DELETE', `/photos/${MINE.id}`)).toHaveLength(1);
  // The older one is taller than it is wide.
  await expect(picture(page)).toHaveJSProperty('naturalHeight', 2);
});

test('a list fetches the small copy, and the recipe the whole one', async ({ page }) => {
  await withPhotos(page, { [ID]: [MINE] });
  const fetched: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/photos/')) fetched.push(new URL(request.url()).search);
  });
  await page.goto('/recipes/?as=list');
  await row(page).scrollIntoViewIfNeeded();
  await expect(row(page).locator('img')).toBeVisible();
  expect(fetched).toContain('?size=small');
  await expectSoundScreen(page);
  fetched.length = 0;
  await page.goto(`/recipes/?as=cards&open=${ID}`);
  await expect(cards(page).getByRole('img', { name: `Photo of ${NAME}` })).toBeVisible();
  expect(fetched).toContain('');
  await expectSoundScreen(page);
});

test('a photo that cannot be fetched leaves the tile, and it can still be changed', async ({
  page,
}) => {
  await withPhotos(page, { [ID]: [MINE] });
  await page.route('**/api/v1/photos/*', (route) => route.abort());
  await open(page);
  await expect(button(page, 'Change photo')).toBeVisible();
  await expect(picture(page)).toHaveCount(0);
});

test('a recipe’s own page has the photo for the household, and for nobody else', async ({
  page,
}) => {
  await withPhotos(page, { [ID]: [MINE] });
  await page.goto(`/recipes/${ID}/`);
  await expect(picture(page)).toBeVisible();
  await expectSoundScreen(page);
});

test('somebody not signed in sees tiles, and is not offered to add a photo', async ({ page }) => {
  await signedOutWith(page);
  await page.goto(`/recipes/${ID}/`);
  await expect(page.locator('.dish-picture--card')).toBeVisible();
  await expect(adder(page)).toHaveCount(0);
  await expect(page.locator('.dish-picture img')).toHaveCount(0);
  // On an iPad it opens beside the list.
  await page.goto(`/recipes/?as=list&open=${ID}`);
  await expect(row(page)).toBeVisible();
  await expect(adder(page)).toHaveCount(0);
  await expect(row(page).locator('.dish-picture')).toBeVisible();
  await expectSoundScreen(page);
});

test('a draft has its picture, but never the page it was read from', async ({ page }) => {
  const worker = await withPhotos(page, { [ID]: [MINE] });
  const draft: Draft = {
    ...agreed<Draft>('drafts-read'),
    source: { images: [{ type: 'image/jpeg', data: OTHER_PHOTO.buffer.toString('base64') }] },
  };
  worker.answer('drafts-read', { status: 200, body: draft });
  await page.goto(`/drafts/?id=${draft.id}`);
  await expect(page.locator('.dish-picture--card')).toHaveClass(/dish-picture--tone-/);
  await expect(page.locator('.dish-picture img')).toHaveCount(0);
  await expectSoundScreen(page);
  // A change to a recipe saved already is for a dish that may have a photo.
  const changed = { ...draft, recipe: { ...draft.recipe, id: ID, name: NAME } };
  worker.answer('drafts-read', { status: 200, body: changed });
  await page.reload();
  await expect(picture(page)).toBeVisible();
  await expectSoundScreen(page);
});
