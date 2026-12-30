/** Saying a recipe is free of an allergen, seeing it on the card, and finding recipes by it. */
import { whatIsChecked, type Draft } from '@cooking-assistant/core';
import { expect, test, type Page } from '@playwright/test';
import { recipes } from '../fixtures/index.ts';
import { agreed, nobodyHasCooked, signedInWith } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const ID = 'example-soup';
const soup = recipes[ID];
if (!soup) throw new Error(`There is no ${ID}`);
const NAME = soup.name;
const row = (page: Page) => page.getByRole('link', { name: new RegExp(`^${NAME}`) });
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
    body: agreed('recipes-mark-checked'),
  });
  await allergens.getByRole('button', { name: 'Yes, it is gluten-free' }).click();
  await expect(allergens.getByRole('button', { name: /^Not checked after all/ })).toBeVisible();
  await expect(page.getByText('Not checked for gluten')).toHaveCount(0);
  expect(worker.sentTo('PUT', DECLARED)).toEqual([
    { list: 'checkedFree', entry: 'gluten', on: true, seen: whatIsChecked(soup) },
  ]);
});

test('a check on a recipe that has since changed is refused, and says so', async ({ page }) => {
  const worker = await signedInWith(page);
  worker.answer('recipes-declare', {
    status: 409,
    body: agreed('recipes-mark-checked', 'conflict'),
  });
  await page.goto(`/change/?recipe=${ID}`);
  const allergens = page.getByRole('region', { name: 'Allergens' });
  await allergens.getByRole('button', { name: /^I’ve checked/ }).click();
  await allergens.getByRole('button', { name: 'Yes, it is gluten-free' }).click();
  await expect(page.getByText(/^This recipe has changed since it was shown here/)).toBeVisible();
  await expect(allergens.getByText('Not checked for gluten')).toBeVisible();
});

test('a name that looks wrong can be put right by a person, food by food', async ({ page }) => {
  const worker = await signedInWith(page);
  const draft = agreed<Draft>('drafts-read');
  const ingredients = [{ id: 'sugar', item: 'barley sugar' }];
  const recipe = { ...soup, id: 'new-soup', ingredients, steps: [], contains: [] };
  worker.answer('drafts-read', {
    status: 200,
    body: { ...draft, recipe, parts: [], flags: [], example: false },
  });
  await page.goto(`/drafts/?id=${draft.id}`);
  await page.getByRole('button', { name: 'Edit the recipe' }).click();
  const allergens = page.getByRole('region', { name: 'Allergens' });
  await expect(allergens.getByText('It is in: barley sugar.')).toBeVisible();
  await allergens.getByRole('button', { name: /^That is wrong/ }).click();
  await expectSoundScreen(page);
  await allergens.getByRole('button', { name: 'Yes, there is no gluten in: barley sugar' }).click();
  await expect(allergens.getByText(/They say there is none in: barley sugar\./)).toBeVisible();
});

test('the filter lists only what was checked, and says how much was not', async ({ page }) => {
  await page.goto('/recipes/?view=dishes');
  await page.getByRole('button', { name: 'Filter' }).click();
  const filter = page.getByRole('group', { name: 'Allergens' });
  await filter.getByRole('button', { name: 'Gluten-free' }).click();
  await expect(page).toHaveURL(/allergens=gluten-free/);
  await expect(page.getByText('Nothing matches.')).toBeVisible();
  await expect(page.getByText(/^Only what somebody has checked\..*\d+ recipes?\.$/)).toBeVisible();
  await expectSoundScreen(page);
  await filter.getByRole('button', { name: 'Not checked for gluten' }).click();
  await expect(row(page)).toBeVisible();
});

test('a row says only what is known, and the list and the recipe say what is not', async ({
  page,
}) => {
  const checked = { ...soup, id: 'checked-soup', name: 'Checked soup', checkedFree: ['gluten'] };
  const worker = await signedInWith(page);
  nobodyHasCooked(worker, [], { [checked.id]: checked });
  await page.goto('/recipes/');
  await expect(page.getByRole('link', { name: /^Checked soup/ })).toContainText('Gluten-free');
  await expect(row(page)).toBeVisible();
  await expect(row(page)).not.toContainText(/gluten/i);
  await expect(
    page.getByText('Where nothing is said about gluten, nobody has checked the recipe for it.'),
  ).toBeVisible();
  await page.goto(`/recipes/${ID}/`);
  await expect(page.getByText('Not checked for gluten')).toBeVisible();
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
  await page.getByRole('button', { name: 'Edit the recipe' }).click();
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
      expect.objectContaining({ recipe: expect.objectContaining({ checkedFree: ['gluten'] }) }),
    ]);
});
