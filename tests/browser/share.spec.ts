/** What another app shared with this one, from the app's side of the page. */
import { expect, test, type Page } from '@playwright/test';
import { inventFrame } from './app-frame.ts';
import { isJpeg, PHOTO, signedInWith } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const LINK = 'https://example.test/soup';
const nothing = { text: null, photo: null, left: 0 };

/** The app says that something is waiting, as it does when it comes to the front. */
const tellPage = (page: Page) =>
  page.evaluate(`window.__bridge.receive({ v: 1, event: 'share.received', data: {} })`);

test('a link shared with the app opens Add a recipe with it filled in, and sends nothing by itself', async ({
  page,
}) => {
  const answers: Record<string, unknown> = { 'share.take': { ...nothing, text: LINK, left: 1 } };
  const asked = await inventFrame(page, answers);
  const worker = await signedInWith(page);
  await page.goto('/');
  await tellPage(page);
  await expect(page).toHaveURL('/add/');
  await expect(page.getByRole('textbox')).toHaveValue(LINK);
  await expect(page.getByText('1 more shared recipe to add after this one.')).toBeVisible();
  expect(asked('share.take')).toEqual([{}]);
  expect(worker.sentTo('POST', '/assistant')).toEqual([]);
  await expectSoundScreen(page);

  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Draft ready.')).toBeVisible();
  answers['share.take'] = { ...nothing, text: 'https://example.test/pie' };
  await page.getByRole('button', { name: 'Ask something else' }).click();
  await expect(page.getByRole('textbox')).toHaveValue('https://example.test/pie');
  await expect(page.getByText('to add after this one')).toHaveCount(0);
});

test('a photo shared with the app is ready to send', async ({ page }) => {
  const photo = { type: 'image/jpeg', data: PHOTO.buffer.toString('base64') };
  await inventFrame(page, { 'share.take': { ...nothing, photo } });
  const worker = await signedInWith(page);
  await page.goto('/add/');
  await expect(page.getByText('Photo added: the one you shared')).toBeVisible();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Draft ready.')).toBeVisible();
  const [sent] = worker.sentTo('POST', '/assistant') as [{ image: { type: string; data: string } }];
  expect(isJpeg(sent.image)).toBe(true);
});

test('something shared never replaces what is being typed', async ({ page }) => {
  const answers: Record<string, unknown> = { 'share.take': nothing };
  const asked = await inventFrame(page, answers);
  await signedInWith(page);
  await page.goto('/add/');
  await expect.poll(() => asked('share.take').length).toBe(1);
  await page.getByRole('textbox').fill('Leek soup');
  answers['share.take'] = { ...nothing, text: LINK };
  await tellPage(page);
  await expect(page.getByRole('textbox')).toHaveValue('Leek soup');
  expect(asked('share.take')).toHaveLength(1);
});

test('something shared never replaces an answer that is on the screen', async ({ page }) => {
  const answers: Record<string, unknown> = { 'share.take': { ...nothing, text: LINK } };
  const asked = await inventFrame(page, answers);
  await signedInWith(page);
  await page.goto('/add/');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Draft ready.')).toBeVisible();
  await tellPage(page);
  await page.waitForTimeout(500);
  await expect(page.getByText('Draft ready.')).toBeVisible();
  expect(asked('share.take')).toHaveLength(1);
});

for (const path of ['/cook/', '/now/', '/drafts/?id=draft-1']) {
  test(`something shared waits while ${path} is open`, async ({ page }) => {
    const asked = await inventFrame(page, { 'share.take': { ...nothing, text: LINK } });
    await signedInWith(page);
    await page.goto(path);
    await tellPage(page);
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(path);
    expect(asked('share.take')).toEqual([]);
  });
}

test('something shared waits until the person has signed in', async ({ page }) => {
  await inventFrame(page);
  await page.goto('/sign-in/');
  await tellPage(page);
  await page.waitForTimeout(500);
  await expect(page).toHaveURL('/sign-in/');
});
