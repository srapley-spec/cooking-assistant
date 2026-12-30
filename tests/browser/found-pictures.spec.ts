/** A picture somebody else took, shown on a recipe until the household has its own. */
import type { DishPhotos } from '@cooking-assistant/core';
import { expect, test, type Page } from '@playwright/test';
import { recipes } from '../fixtures/index.ts';
import { PHOTO, signedInWith, signedOutWith } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const ID = 'example-steamed-carrots';
const NAME = recipes[ID]?.name ?? '';
const OWN: DishPhotos = {
  [ID]: [{ id: 'own', url: '/api/v1/photos/own', small: '/api/v1/photos/own?size=small' }],
};

const found = (page: Page) => page.getByRole('img', { name: `Picture for ${NAME}` });
const own = (page: Page) => page.getByRole('img', { name: `Photo of ${NAME}` });
const credit = (page: Page) => page.getByText('Not our photo');

async function signedIn(page: Page, photos: DishPhotos): Promise<void> {
  const worker = await signedInWith(page);
  worker.answer('library-read', { status: 200, body: { v: 1, recipes: {}, menus: {}, photos } });
  await page.route('**/api/v1/photos/*', (route) =>
    route.fulfill({ body: PHOTO.buffer, contentType: PHOTO.mimeType }),
  );
}

test('anyone sees it on the recipe’s own page, with who took it and on what terms', async ({
  page,
}) => {
  await signedOutWith(page);
  await page.goto(`/recipes/${ID}/`);
  await expect(found(page)).toHaveJSProperty('naturalWidth', 1080);
  await expect(credit(page)).toHaveText(
    'Not our photo: Invented carrots by A. Photographer, CC BY-SA 4.0. Cropped.',
  );
  await expect(page.getByRole('link', { name: 'Invented carrots' })).toHaveAttribute(
    'href',
    'https://pictures.example/invented-carrots',
  );
  await expectSoundScreen(page);
});

test('a list has the small copy', async ({ page }) => {
  await signedOutWith(page);
  await page.goto('/recipes/?as=list');
  const picture = page
    .getByRole('link', { name: new RegExp(`^${NAME}`) })
    .first()
    .locator('img');
  await picture.scrollIntoViewIfNeeded();
  await expect(picture).toHaveJSProperty('naturalWidth', 480);
  await expectSoundScreen(page);
});

test('the household can add its own, and its own takes the place of it, credit and all', async ({
  page,
}) => {
  await signedIn(page, {});
  await page.goto(`/recipes/${ID}/`);
  await expect(found(page)).toBeVisible();
  await expectSoundScreen(page);
  await page.getByLabel('Add a photo of the dish').setInputFiles(PHOTO);
  await expect(own(page)).toHaveAttribute('src', /^blob:/);
  await expect(found(page)).toHaveCount(0);
  await expect(credit(page)).toHaveCount(0);
});

test('a photo the household already has is shown first', async ({ page }) => {
  await signedIn(page, OWN);
  await page.goto(`/recipes/${ID}/`);
  // One the script fetched with the sign-in, not the public one the page was built with.
  await expect(own(page)).toHaveAttribute('src', /^blob:/);
  await expect(own(page)).toHaveCount(1);
  await expect(credit(page)).toHaveCount(0);
});

test('one that cannot be fetched leaves the tile', async ({ page }) => {
  await signedOutWith(page);
  await page.route('**/pictures/**', (route) => route.abort());
  await page.goto('/recipes/?as=list');
  const row = page.getByRole('link', { name: new RegExp(`^${NAME}`) }).first();
  await row.scrollIntoViewIfNeeded();
  await expect(row.locator('.dish-picture__plate')).toBeVisible();
  await expect(row.locator('img')).toHaveCount(0);
});

for (const [who, prepare] of [
  ['somebody not signed in', signedOutWith],
  ['the household', (page: Page) => signedIn(page, {})],
] as const) {
  test(`one that fails before the script runs leaves the tile and no credit, for ${who}`, async ({
    page,
  }) => {
    await prepare(page);
    await page.route('**/pictures/**', (route) => route.abort());
    // The scripts wait until the picture has failed. WebKit may not ask for it until they have run,
    // so they do not wait for ever: the tile has to show either way.
    const failed = page
      .waitForEvent('requestfailed', {
        predicate: (request) => request.url().includes('/pictures/'),
        timeout: 3000,
      })
      .catch(() => undefined);
    await page.route('**/assets/*.js', async (route) => {
      await failed;
      await route.fallback();
    });
    await page.goto(`/recipes/${ID}/`);
    await expect(page.locator('.dish-picture--card .dish-picture__plate')).toBeVisible();
    await expect(page.locator('.dish-picture--card img')).toHaveCount(0);
    await expect(credit(page)).toHaveCount(0);
  });
}

test('pictures are not among the files kept for reading offline', async ({ request }) => {
  const worker = await (await request.get('/sw.js')).text();
  expect(worker).toContain('/recipes/');
  expect(worker).not.toContain('/pictures/');
});
