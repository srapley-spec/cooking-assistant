/** Choosing the photos a recipe is read from, and what goes wrong with them. */
import { MAX_RECIPE_PHOTOS, type Draft } from '@cooking-assistant/core';
import { expect, test } from '@playwright/test';
import { agreed, OTHER_PHOTO, PHOTO, signedInWith } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const PHOTOS = 'Take or choose photos';
const MAKE = 'Make the recipe';
const photos = (count: number) => Array.from({ length: count }, () => PHOTO);
const NOT_A_PHOTO = {
  name: 'list.png',
  mimeType: 'image/png',
  buffer: Buffer.from('not a photo'),
};

test('a recipe takes no more photos than the most it can have', async ({ page }) => {
  await signedInWith(page);
  await page.goto('/add/');
  await page.getByLabel(PHOTOS).setInputFiles(photos(MAX_RECIPE_PHOTOS + 1));
  await expect(page.getByText('The rest were left out.')).toBeVisible();
  await expect(page.getByRole('img', { name: /^Photo/ })).toHaveCount(MAX_RECIPE_PHOTOS);
  await expect(page.getByLabel('Add another page')).toHaveCount(0);
});

test('a file that is not a photo is left out by name, and the others are kept', async ({
  page,
}) => {
  await signedInWith(page);
  await page.goto('/add/');
  await page.getByLabel(PHOTOS).setInputFiles(NOT_A_PHOTO);
  await expect(page.getByText('list.png could not be read as a photo')).toBeVisible();
  await page.getByLabel(PHOTOS).setInputFiles([NOT_A_PHOTO, PHOTO]);
  await expect(page.getByRole('img', { name: /^Photo/ })).toHaveCount(1);
  await expect(page.getByText('list.png could not be read as a photo')).toBeVisible();
});

test('photos are kept when the assistant does not answer', async ({ page }) => {
  const worker = await signedInWith(page);
  worker.answer('assistant-capture-photos', {
    status: 503,
    body: agreed('assistant-adjust', 'unavailable'),
  });
  await page.goto('/add/');
  await page.getByLabel(PHOTOS).setInputFiles(photos(2));
  await page.getByRole('button', { name: MAKE }).click();
  await expect(page.getByText('The assistant is not available.')).toBeVisible();
  await expect(page.getByRole('img', { name: /^Photo/ })).toHaveCount(2);
  await expect(page.getByRole('button', { name: MAKE })).toBeEnabled();

  await page.getByRole('button', { name: 'Remove photo 2' }).click();
  await page.getByRole('button', { name: 'Remove photo 1' }).click();
  await page.getByRole('button', { name: 'Paste a link' }).click();
  await expect(page.getByRole('textbox')).toBeVisible();
  await expect(page.getByText('The assistant is not available.')).toHaveCount(0);
});

test('nothing can be sent until every chosen photo is ready', async ({ page }) => {
  await signedInWith(page);
  await page.goto('/add/');
  await page.getByLabel(PHOTOS).setInputFiles(PHOTO);
  const make = page.getByRole('button', { name: MAKE });
  await expect(make).toBeEnabled();
  await page.evaluate(`{
    const open = window.createImageBitmap;
    const held = new Promise((resolve) => (window.finishPhotos = resolve));
    window.createImageBitmap = (photo) => held.then(() => open(photo));
  }`);
  await page.getByLabel('Add another page').setInputFiles(OTHER_PHOTO);
  await expect(page.getByText('Getting the photos ready…')).toBeVisible();
  await expect(make).toBeDisabled();
  await page.evaluate('window.finishPhotos()');
  await expect(page.getByRole('img', { name: 'Photo 2' })).toBeVisible();
  await expect(make).toBeEnabled();
});

test('a draft is checked against its photos, which open at a size to read', async ({ page }) => {
  const worker = await signedInWith(page);
  const draft = agreed<Draft>('drafts-read');
  await page.goto('/add/');
  const first = await page.screenshot({ type: 'jpeg' });
  await page.getByRole('button', { name: 'Paste a link' }).click();
  const second = await page.screenshot({ type: 'jpeg' });
  const images = [first, second].map((photo) => ({
    type: 'image/jpeg' as const,
    data: photo.toString('base64'),
  }));
  worker.answer('drafts-read', { status: 200, body: { ...draft, source: { images } } });
  await page.goto('/drafts/?id=draft-1');
  await expect(page.getByRole('img', { name: /^Photo/ })).toHaveCount(2);
  const full = page.getByRole('img', { name: 'full size' });
  await expect(full).toHaveCount(0);

  const shown = async () => (await full.getAttribute('src'))?.split(',')[1];
  await page.getByRole('button', { name: 'Read photo 1' }).click();
  await expect(full).toBeInViewport();
  expect(await shown()).toBe(images[0]?.data);
  const { actual, drawn } = await full.evaluate(
    (photo: { naturalWidth: number; width: number }) => ({
      actual: photo.naturalWidth,
      drawn: photo.width,
    }),
  );
  expect(drawn).toBe(actual);
  await expectSoundScreen(page);

  await page.getByRole('button', { name: 'Read photo 2' }).click();
  await expect(full).toHaveCount(1);
  expect(await shown()).toBe(images[1]?.data);
  await page.getByRole('button', { name: 'Close photo 2' }).click();
  await expect(full).toHaveCount(0);
});
