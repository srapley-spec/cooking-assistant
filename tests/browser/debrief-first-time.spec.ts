import type { Debrief } from '@cooking-assistant/core';
import { expect, test } from '@playwright/test';
import { agreed, nobodyHasCooked, signedInWith } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const DEBRIEF = '/debrief/?id=example-1';

test('a dish made for the first time can be marked as cooked here, and undone', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  nobodyHasCooked(worker, ['example-soup']);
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
  nobodyHasCooked(await signedInWith(page), []);
  await page.goto(DEBRIEF);
  await expect(page.getByText(/^Example lunch, /)).toBeVisible();
  await expect(page.getByRole('button', { name: 'We’ve cooked it' })).toHaveCount(0);
});

test('nothing is asked until the cook has ended', async ({ page }) => {
  const worker = await signedInWith(page);
  const debrief = agreed<Debrief>('cooks-debrief');
  const cook = { ...debrief.cook, finished: false };
  nobodyHasCooked(worker, ['example-soup']);
  worker.answer('cooks-debrief', { status: 200, body: { ...debrief, cook } });
  await page.goto(DEBRIEF);
  await expect(page.getByText(/^Example lunch, /)).toBeVisible();
  await expect(page.getByRole('button', { name: 'We’ve cooked it' })).toHaveCount(0);
});
