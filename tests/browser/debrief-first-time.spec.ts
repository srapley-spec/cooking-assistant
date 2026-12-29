import { expect, test } from '@playwright/test';
import { recipes } from '../fixtures/index.ts';
import { agreed, signedInWith } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const DEBRIEF = '/debrief/?id=example-1';

test('a dish made for the first time can be marked as cooked here, and undone', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  const soup = { ...recipes['example-soup'], untested: true };
  const stored = { ...agreed<object>('library-read'), recipes: { 'example-soup': soup } };
  worker.answer('library-read', { status: 200, body: stored });
  await page.goto(DEBRIEF);
  await expect(page.getByRole('heading', { name: 'Made for the first time?' })).toBeVisible();
  await page.getByRole('button', { name: 'We’ve cooked it' }).click();
  await expect(page.getByText('Marked as cooked just now.')).toBeVisible();
  expect(worker.sentTo('POST', '/recipes/example-soup/cooked')).toHaveLength(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'We’ve cooked it' })).toBeVisible();
  await expectSoundScreen(page);
});

test('nothing is asked about dishes cooked before', async ({ page }) => {
  await signedInWith(page);
  await page.goto(DEBRIEF);
  await expect(page.getByText(/^Example lunch, /)).toBeVisible();
  await expect(page.getByRole('button', { name: 'We’ve cooked it' })).toHaveCount(0);
});
