import { expect, test } from '@playwright/test';
import { signIn } from './invented-cook.ts';
import { CONFLICT, inventStore } from './invented-store.ts';
import { expectSoundScreen } from './screen.ts';

test.skip(({ viewport }) => viewport?.height === 640, 'The kitchen wall shows only the cook.');

test('a person can be added, with a need and how they like things', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto('/people/');
  await signIn(page);
  await expect(page.getByRole('link', { name: /^Robin/ })).toContainText('No celery');
  await expectSoundScreen(page);
  await page.getByLabel('Someone else').fill('Sky');
  await page.getByRole('button', { name: 'Add a person' }).click();
  await expect(page.getByRole('heading', { name: 'Sky' })).toBeVisible();
  await page.getByLabel(/What they cannot have/).fill('nuts');
  await page.getByRole('button', { name: 'Add this need' }).click();
  await expect(page.getByText('No nuts').first()).toBeVisible();
  await page.getByRole('button', { name: 'Soft' }).click();
  await expect(page.getByText('Vegetable doneness: Soft')).toBeVisible();
  await expectSoundScreen(page);
  expect(home.household?.needs.at(-1)).toMatchObject({ who: 'sky', avoid: ['nuts'] });
  expect(home.household?.preferences.at(-1)).toMatchObject({ who: 'sky', option: 'soft' });
});

test('removing someone takes a second press, and takes what was said about them', async ({
  page,
}) => {
  const home = await inventStore(page);
  await page.goto('/people/?id=robin');
  await signIn(page);
  await page.getByRole('button', { name: 'Remove Robin' }).click();
  expect(home.changes.filter((change) => change.startsWith('PUT /private'))).toEqual([]);
  await page.getByRole('button', { name: 'Yes, remove Robin' }).click();
  await expect(page.getByRole('link', { name: /^Ash/ })).toBeVisible();
  expect(home.household?.people.map(({ id }) => id)).toEqual(['ash', 'kit']);
  expect(home.household?.needs.map(({ who }) => who)).not.toContain('robin');
});

test('when someone else saved first it says so and nothing typed is lost', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto('/kitchen/');
  await signIn(page);
  await page.getByLabel('Something else you cook with').fill('Griddle');
  home.refuseWith = CONFLICT;
  await page.getByRole('button', { name: 'Add equipment' }).click();
  await expect(page.getByText(/Someone else changed this first/)).toBeVisible();
  await expect(page.getByLabel('Something else you cook with')).toHaveValue('Griddle');
});

test('equipment can be described, and what recipes ask for is offered', async ({ page }) => {
  const home = await inventStore(page);
  home.kitchen = { v: 1, probes: 0, equipment: [{ id: 'main-oven', label: 'Main oven' }] };
  await page.goto('/kitchen/');
  await signIn(page);
  await page.getByRole('button', { name: 'Hob' }).click();
  await expect(page.getByRole('link', { name: /^Hob/ })).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('link', { name: /^Main oven/ }).click();
  await page.getByRole('button', { name: 'One more thing' }).click();
  await page.getByLabel('How it behaves').fill('Invented: hot at the back');
  await page.getByRole('button', { name: 'Save the details' }).click();
  await expect
    .poll(() => home.kitchen?.equipment[0])
    .toEqual({
      id: 'main-oven',
      label: 'Main oven',
      capacity: 2,
      notes: 'Invented: hot at the back',
    });
  await expectSoundScreen(page);
});
