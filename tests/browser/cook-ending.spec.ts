/** The end of a cook: one question, save it or delete it. */
import { expect, test, type Page } from '@playwright/test';
import { inventWorker, signIn } from './invented-cook.ts';
import { inventMeal } from './invented-meal.ts';
import { expectSoundScreen } from './screen.ts';

const PARSNIPS = 'Put the example parsnips in the oven';

test.use({ timezoneId: 'Europe/London' });

async function open(page: Page) {
  const worker = await inventWorker(page);
  worker.cook = inventMeal();
  await page.goto('/cook/');
  await signIn(page);
  await expect(page.getByText(PARSNIPS).first()).toBeVisible();
  return worker;
}

test('finishing is one question, and saving opens the meal as saved', async ({ page }) => {
  const worker = await open(page);
  await page.getByRole('button', { name: 'Finish the cook' }).click();
  expect(worker.asked).toEqual([]);
  await page.getByRole('button', { name: 'Not yet, keep cooking' }).click();
  await expect(page.getByRole('button', { name: 'Save it' })).toHaveCount(0);
  expect(worker.asked).toEqual([]);

  await page.getByRole('button', { name: 'Finish the cook' }).click();
  // Every answer is in sight without scrolling, though the button was at the foot of the page.
  for (const name of ['Save it', 'Delete it', 'Not yet, keep cooking']) {
    await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  }
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Save it' }).click();
  await page.waitForURL('**/debrief/?id=example-cook');
  // Saving asks for one thing. What follows it is the meal's page reading what it shows.
  expect(worker.asked[0]).toEqual({ action: 'finish', body: {} });
  expect(worker.asked.filter(({ body }) => body !== null)).toHaveLength(1);
  expect(worker.asked.map(({ action }) => action)).not.toContain('delete');
});

test('deleting at the end takes the cook out, and Home offers to put it back', async ({ page }) => {
  const worker = await open(page);
  await page.getByRole('button', { name: 'Finish the cook' }).click();
  await page.getByRole('button', { name: 'Delete it' }).click();
  await expect(page.getByText('Cook deleted.')).toBeVisible();
  expect(worker.asked).toEqual([{ action: 'delete', body: null }]);
  await page.getByRole('button', { name: 'Undo that' }).click();
  await page.waitForURL('**/debrief/?id=example-cook');
  expect(worker.asked.at(-1)).toEqual({ action: 'restore', body: null });
});

test('a cook that could not be deleted is still there, and says so', async ({ page }) => {
  const worker = await open(page);
  await page.getByRole('button', { name: 'Finish the cook' }).click();
  worker.online = false;
  await page.getByRole('button', { name: 'Delete it' }).click();
  await expect(page.getByText(/may or may not have been saved/)).toBeVisible();
  await expect(page.getByText(PARSNIPS).first()).toBeVisible();
});
