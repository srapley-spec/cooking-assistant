import type { Draft } from '@cooking-assistant/core';
import { expect, test } from '@playwright/test';
import { agreed, signedInWith } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const ASKED = 'A vegetable traybake for four, in under an hour.';

test('asking for a new recipe brings back a draft that says nobody has cooked it', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  const draft = agreed<Draft>('drafts-read');
  worker.answer('drafts-read', {
    status: 200,
    body: { ...draft, recipe: { ...draft.recipe, untested: true }, source: { text: ASKED } },
  });
  await page.goto('/new-recipe/');
  await expect(page.getByRole('button', { name: 'Send' })).toBeDisabled();
  await page.getByRole('textbox').fill(ASKED);
  await page.getByRole('button', { name: 'Robin' }).click();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Your recipe is ready to look at.')).toBeVisible();
  expect(worker.sentTo('POST', '/assistant')).toEqual([
    { job: 'invent', text: ASKED, context: { coming: { ids: ['robin'], others: 0 } } },
  ]);

  await page.getByRole('link', { name: 'Look at the recipe' }).click();
  await expect(page.getByText('You asked for')).toBeVisible();
  await expect(page.getByText(ASKED)).toBeVisible();
  await expect(page.getByText('nobody has cooked it')).toBeVisible();
  await expect(page.getByRole('button', { name: 'I’ve read it: save the recipe' })).toBeVisible();
});

test('with nobody chosen it says whose needs count, and sends no names', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto('/new-recipe/');
  await expect(page.getByText('With nobody chosen, that is everyone in People.')).toBeVisible();
  await page.getByRole('textbox').fill(ASKED);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('link', { name: 'Look at the recipe' })).toBeVisible();
  expect(worker.sentTo('POST', '/assistant')).toEqual([
    { job: 'invent', text: ASKED, context: {} },
  ]);
});

for (const [when, answer] of [
  ['before anybody is listed', { status: 200, body: { v: 1, revision: 0, household: null } }],
  ['when the list cannot be fetched', { status: 503, body: agreed('drafts-read', 'not-found') }],
] as const)
  test(`it works ${when}`, async ({ page }) => {
    const worker = await signedInWith(page);
    worker.answer('people-read', answer);
    await page.goto('/new-recipe/');
    await page.getByRole('textbox').fill(ASKED);
    await expect(page.getByRole('button', { name: 'Send' })).toBeEnabled();
    await expect(page.getByText('Who is eating?')).toHaveCount(0);
  });
