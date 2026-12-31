/** Frozen or spare food that nobody has checked for somebody who cannot have something. */
import { expect, test, type Page } from '@playwright/test';
import household from '../private-examples/household.json' with { type: 'json' };
import type { Household } from '@cooking-assistant/core';
import { signIn } from './invented-cook.ts';
import { FROZEN, inventFreezer } from './invented-freezer.ts';
import { inventWeek } from './invented-week.ts';
import { expectSoundScreen } from './screen.ts';

test.skip(({ viewport }) => viewport?.height === 640, 'The kitchen wall shows only the cook.');

const NEEDS = {
  ...household,
  needs: [{ id: 'robin-gluten', who: 'robin', label: 'No gluten', avoid: ['gluten'] }],
} as Household;
const WARNING = 'Nobody has checked Leeks for gluten. Robin can’t have it, so check.';
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

test('it is never used in one tap: the packet has to be read first', async ({ page }) => {
  const week = await inventWeek(page);
  week.store.freezer = FROZEN.filter(({ id }) => id === 'leeks');
  week.eating = NEEDS;
  await page.goto('/week/?view=shopping');
  await signIn(page);
  await expect(page.getByText(WARNING)).toBeVisible();
  await expect(button(page, /use it: Leeks/i)).toHaveCount(0);
  const check = button(page, 'Check it: Leeks, 500 g, from the freezer');
  await check.click();
  await expect(page.getByText('Read the packet or the label first.')).toBeVisible();
  await expectSoundScreen(page);
  await button(page, 'Leave it').click();
  expect(week.changes).toEqual([]);

  await check.click();
  await button(page, 'I’ve checked, and it is enough').click();
  await expect.poll(() => week.changes).toEqual(['PUT /shopping/leeks-count/frozen']);
  expect(week.frozenSent).toMatchObject({ thing: 'leeks', checked: ['gluten'] });
});

test('spare food in the house is held to the same', async ({ page }) => {
  const week = await inventWeek(page);
  week.spare = [{ id: 'leeks-count', item: 'leeks', text: '2 leeks', quantity: 2 }];
  week.eating = NEEDS;
  await page.goto('/week/?view=shopping');
  await signIn(page);
  await expect(page.getByText(WARNING.replace('Leeks', 'leeks'))).toBeVisible();
  await expect(button(page, /use it: 2 leeks/i)).toHaveCount(0);
  await button(page, 'Check it: 2 leeks spare').click();
  await expectSoundScreen(page);
  expect(week.changes).toEqual([]);
  const asked = page.waitForRequest((request) => request.method() === 'PUT');
  await button(page, 'I’ve checked, use it').click();
  expect((await asked).postDataJSON()).toMatchObject({ mark: 'use-spare', checked: ['gluten'] });
});

test('what was being checked starts again when something else is offered', async ({ page }) => {
  const week = await inventWeek(page);
  const [leeks] = FROZEN.filter(({ id }) => id === 'leeks');
  if (!leeks) throw new Error('the leeks are invented');
  week.store.freezer = [leeks];
  week.eating = NEEDS;
  await page.goto('/week/?view=shopping');
  await signIn(page);
  await button(page, /^Check it/).click();
  week.store.freezer = [{ ...leeks, id: 'other', amount: { quantity: 1, unit: 'tub' } }];
  await page.getByRole('checkbox', { name: /butter/ }).click();
  await expect(button(page, 'Check it: Leeks, 1 tub, from the freezer')).toBeVisible();
  await expect(button(page, /^I’ve checked/)).toHaveCount(0);
});

test('asking for ideas for it says so too, for whoever is eating', async ({ page }) => {
  await inventFreezer(page);
  await page.route(/\/private\/people$/, (route) =>
    route.fulfill({ json: { v: 1, revision: 1, household: NEEDS } }),
  );
  await page.goto('/new-recipe/?freezer=leeks');
  await expect(page.getByText('Not counted: Robin (No gluten).')).toBeVisible();
  await expect(page.getByText(WARNING)).toHaveCount(0);
  await button(page, 'Ash').click();
  await expect(page.getByText(WARNING)).toHaveCount(0);
  await button(page, 'Robin').click();
  await expect(page.getByText(WARNING)).toBeVisible();
  await expect(page.getByText('Not counted')).toHaveCount(0);
  await expectSoundScreen(page);
});

test('when the list of people does not load, it says to check for everyone', async ({ page }) => {
  await inventFreezer(page);
  await page.route(/\/private\/people$/, (route) => route.abort());
  await page.goto('/new-recipe/?freezer=leeks');
  await expect(page.getByText('The list of people didn’t load')).toBeVisible();
});
