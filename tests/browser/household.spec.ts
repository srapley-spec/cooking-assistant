import type { Proposal } from '@cooking-assistant/core';
import { expect, test } from '@playwright/test';
import { agreed, signedInWith } from './contract-worker.ts';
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
  await page.getByLabel(/What they cannot have/).fill('milk and nutts');
  await page.getByRole('button', { name: 'Add this need' }).click();
  await expect(page.getByRole('button', { name: 'Remove No milk' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove No nutts' })).toBeVisible();
  await expect(page.getByText(/No recipe names this yet/)).toHaveCount(1);
  await page.getByRole('button', { name: 'Soft' }).click();
  await expect(page.getByText('Vegetable doneness: Soft')).toBeVisible();
  await expectSoundScreen(page);
  expect(home.household?.needs.slice(-2)).toMatchObject([
    { who: 'sky', avoid: ['milk'] },
    { who: 'sky', avoid: ['nutts'] },
  ]);
  expect(home.household?.preferences.at(-1)).toMatchObject({ who: 'sky', option: 'soft' });
});

test('somebody who does not sign in is given a heart and a picture', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto('/people/?id=kit');
  await signIn(page);
  const heart = page.getByRole('region', { name: 'Their heart' });
  await expect(heart.getByRole('button', { name: 'No heart', pressed: true })).toBeVisible();
  await heart.getByRole('button', { name: 'Glasses' }).click();
  await expect(heart.getByRole('button', { name: 'Glasses', pressed: true })).toBeVisible();
  expect(home.household?.people[2]).toEqual({ id: 'kit', name: 'Kit', heart: { face: 'tousled' } });
  await expectSoundScreen(page);
  await heart.getByRole('button', { name: 'No heart' }).click();
  await expect(heart.getByRole('button', { name: 'No heart', pressed: true })).toBeVisible();
  // The button shows as pressed before the save has arrived.
  await expect.poll(() => home.household?.people[2]).toEqual({ id: 'kit', name: 'Kit' });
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

test('an oven shows how long things really took in it', async ({ page }) => {
  await inventStore(page);
  await page.goto('/kitchen/?id=main-oven');
  await signIn(page);
  await expect(page.getByText(/Took 1 hr 20 min, planned 1 hr 55 min/)).toBeVisible();
  await expectSoundScreen(page);
});

test('two quick taps both count', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto('/kitchen/');
  await signIn(page);
  const probes = home.kitchen?.probes ?? 0;
  await page.getByRole('button', { name: 'One more probe' }).dblclick();
  await expect.poll(() => home.kitchen?.probes).toBe(probes + 2);
});

test('after someone else saved first, their words replace what was typed', async ({ page }) => {
  const home = await inventStore(page);
  const oven = (notes: string) => ({
    ...{ v: 1 as const, probes: 0 },
    equipment: [{ id: 'main-oven', label: 'Main oven', notes }],
  });
  home.kitchen = oven('Invented: as it was');
  await page.goto('/kitchen/?id=main-oven');
  await signIn(page);
  const notes = page.getByLabel('How it behaves');
  const save = page.getByRole('button', { name: 'Save the details' });
  await notes.fill('Mine');
  home.refuseWith = { status: 503, json: { v: 1, error: { code: 'unavailable', message: '' } } };
  await save.click();
  await expect(page.getByText(/Something went wrong/)).toBeInViewport();
  await expect(notes).toHaveValue('Mine');
  home.refuseWith = CONFLICT;
  home.kitchen = oven('Theirs');
  await save.click();
  await expect(notes).toHaveValue('Theirs');
});

test('only changes to how people like things are offered beside the people', async ({ page }) => {
  const worker = await signedInWith(page);
  const { proposals, ...rest } = agreed<{ proposals: [Proposal] }>('proposals-list');
  const [meal] = proposals;
  const liking = { ...meal, id: 'liking', kind: 'preference', title: 'Softer carrots' };
  worker.answer('proposals-list', { status: 200, body: { ...rest, proposals: [meal, liking] } });
  await page.goto('/people/');
  await expect(page.getByRole('button', { name: /^Accept/ })).toHaveCount(1);
  await expect(page.getByText('Softer carrots')).toBeVisible();
  await expect(page.getByText(meal.title)).toHaveCount(0);
});
