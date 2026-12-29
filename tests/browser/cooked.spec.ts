/** Saying that a made-up recipe has been cooked, from its card. */
import { expect, test, type Page } from '@playwright/test';
import { recipes } from '../fixtures/index.ts';
import { agreed, signedInWith } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const ID = 'example-soup';
const COOKED = `/recipes/${ID}/cooked`;
const button = (page: Page) => page.getByRole('button', { name: 'We’ve cooked it', exact: true });

async function openMadeUp(page: Page) {
  const worker = await signedInWith(page);
  const soup = { ...recipes[ID], untested: true };
  const body = { ...agreed<object>('library-read'), recipes: { [ID]: soup }, menus: {} };
  worker.answer('library-read', { status: 200, body });
  await page.goto(`/recipes/?open=${ID}`);
  await expect(button(page)).toBeVisible();
  return worker;
}

test('a made-up recipe is marked as cooked with a second tap, and says so', async ({ page }) => {
  const worker = await openMadeUp(page);
  await expectSoundScreen(page);
  await button(page).click();
  expect(worker.sentTo('POST', COOKED)).toHaveLength(0);
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Yes, we’ve cooked it' }).click();
  await expect(page.getByText('Marked as cooked.')).toBeVisible();
  await expect(page.getByText('Not cooked yet')).toHaveCount(0);
  expect(worker.sentTo('POST', COOKED)).toHaveLength(1);
});

test('if it cannot be saved it says so, and the mark stays', async ({ page }) => {
  const worker = await openMadeUp(page);
  worker.answer('recipes-cooked', { status: 503, body: agreed('drafts-confirm', 'unavailable') });
  await button(page).click();
  await page.getByRole('button', { name: 'Yes, we’ve cooked it' }).click();
  await expect(page.getByText('Something went wrong')).toBeVisible();
  await expect(page.getByText('Not cooked yet').first()).toBeVisible();
});

test('any other recipe has no such button', async ({ page }) => {
  await signedInWith(page);
  await page.goto(`/recipes/${ID}/`);
  await expect(page.getByRole('button', { name: 'Change where it is filed' })).toBeVisible();
  await expect(button(page)).toHaveCount(0);
});
