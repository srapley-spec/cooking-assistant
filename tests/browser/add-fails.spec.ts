/** Adding a recipe when the assistant cannot answer: what is said, and what is kept. */
import { expect, test } from '@playwright/test';
import { agreed, signedInWith } from './contract-worker.ts';

const MAKE = 'Make the recipe';

test('when the allowance is spent it says so, and the words are kept', async ({ page }) => {
  const worker = await signedInWith(page);
  worker.answer('assistant-capture', {
    status: 429,
    body: agreed('assistant-adjust', 'cap-reached'),
  });
  await page.goto('/add/');
  await page.getByRole('button', { name: 'Type it in' }).click();
  await page.getByRole('textbox').fill('Leek soup');
  await page.getByRole('button', { name: MAKE }).click();
  await expect(page.getByText('used this month’s allowance')).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveValue('Leek soup');
  await expect(page.getByRole('button', { name: MAKE })).toBeEnabled();
});

test('when no answer comes back it says the recipe may still arrive, so it is not sent twice', async ({
  page,
}) => {
  await signedInWith(page);
  await page.goto('/add/');
  await page.getByRole('button', { name: 'Type it in' }).click();
  await page.getByRole('textbox').fill('Leek soup');
  await page.route('**/api/v1/assistant', (route) => route.abort());
  await page.getByRole('button', { name: MAKE }).click();
  await expect(page.getByText('Check the connection.')).toBeVisible();
  await expect(page.getByText('the recipe may still arrive')).toBeVisible();
  await expect(page.getByText('look in Waiting for you on Home')).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveValue('Leek soup');
});

test('a recipe sent again while it is still being read is said to be on its way', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  worker.answer('assistant-capture', {
    status: 409,
    body: { v: 1, error: { code: 'conflict', message: 'This is still being read.' } },
  });
  await page.goto('/add/');
  await page.getByRole('button', { name: 'Type it in' }).click();
  await page.getByRole('textbox').fill('Leek soup');
  await page.getByRole('button', { name: MAKE }).click();
  await expect(page.getByText('This recipe is still being read.')).toBeVisible();
});
