/** Saying a recipe is free of an allergen, seeing it on the card, and finding recipes by it. */
import type { Draft } from '@cooking-assistant/core';
import { expect, test } from '@playwright/test';
import { recipes } from '../fixtures/index.ts';
import { agreed, signedInWith } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const ID = 'example-soup';
const NAME = recipes[ID]?.name ?? '';
const DECLARED = `/recipes/${ID}/declared`;

test('a recipe nobody has checked says so, until a person has checked it', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto(`/change/?recipe=${ID}`);
  const allergens = page.getByRole('region', { name: 'Allergens' });
  await expect(allergens.getByText('Not checked for gluten')).toBeVisible();
  await expect(allergens.getByText('Read the packet for: stock.')).toBeVisible();
  await allergens.getByRole('button', { name: /^I’ve checked/ }).click();
  await expect(allergens.getByText(/^Say so only if you have checked/)).toBeVisible();
  await expectSoundScreen(page);
  expect(worker.sentTo('PUT', DECLARED)).toEqual([]);

  worker.answer('recipes-declare', {
    status: 201,
    body: { ...agreed<object>('recipes-declare'), entries: ['gluten-free'] },
  });
  await allergens.getByRole('button', { name: 'Yes, it is gluten-free' }).click();
  await expect(allergens.getByRole('button', { name: /^Not checked after all/ })).toBeVisible();
  await expect(page.getByText('Not checked for gluten')).toHaveCount(0);
  expect(worker.sentTo('PUT', DECLARED)).toEqual([
    { list: 'diet', entry: 'gluten-free', on: true },
  ]);
});

test('the filter lists only what was checked, and says how much was not', async ({ page }) => {
  await page.goto('/recipes/?view=dishes');
  const filter = page.getByRole('group', { name: 'Allergens' });
  await filter.getByRole('button', { name: 'Gluten-free' }).click();
  await expect(page).toHaveURL(/allergens=gluten-free/);
  await expect(page.getByText('Nothing matches.')).toBeVisible();
  await expect(page.getByText(/^Only what somebody has checked\..*\d+ recipes?\.$/)).toBeVisible();
  await expectSoundScreen(page);
  await filter.getByRole('button', { name: 'Not checked for gluten' }).click();
  await expect(page.getByRole('link', { name: new RegExp(`^${NAME}`) })).toContainText(
    'Not checked for gluten',
  );
});

test('a draft is checked before it is saved, and again if an ingredient is added', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  const draft = agreed<Draft>('drafts-read');
  worker.answer('drafts-read', {
    status: 200,
    body: {
      ...draft,
      recipe: { ...recipes[ID], id: 'new-soup' },
      parts: [],
      flags: [],
      example: false,
    },
  });
  await page.goto(`/drafts/?id=${draft.id}`);
  const allergens = page.getByRole('region', { name: 'Allergens' });
  const say = async () => {
    await allergens.getByRole('button', { name: /^I’ve checked/ }).click();
    await allergens.getByRole('button', { name: 'Yes, it is gluten-free' }).click();
    await expect(allergens.getByRole('button', { name: /^Not checked after all/ })).toBeVisible();
  };
  await say();
  await page.getByLabel(/^Something missing\?/).fill('soy sauce');
  await page.getByRole('button', { name: 'Add ingredient' }).click();
  await expect(allergens.getByText('Not checked for gluten')).toBeVisible();
  await say();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: /save the recipe$/ }).click();
  await expect
    .poll(() => worker.sentTo('POST', `/drafts/${draft.id}/confirm`))
    .toEqual([
      expect.objectContaining({ recipe: expect.objectContaining({ diet: ['gluten-free'] }) }),
    ]);
});
