/** What was seen in the cupboard is apart from what has to be bought. */
import type { Household } from '@cooking-assistant/core';
import { expect, test, type Page } from '@playwright/test';
import { cupboard } from '../fixtures/index.ts';
import household from '../private-examples/household.json' with { type: 'json' };
import { signIn } from './invented-cook.ts';
import { inventWeek, SOUP, type InventedWeek } from './invented-week.ts';
import { expectSoundScreen } from './screen.ts';

test.skip(({ viewport }) => viewport?.height === 640, 'The kitchen wall shows only the cook.');

const NEEDS = {
  ...household,
  needs: [{ id: 'robin-gluten', who: 'robin', label: 'No gluten', avoid: ['gluten'] }],
} as Household;
const group = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

async function openShop(page: Page, set: Partial<InventedWeek> = {}): Promise<InventedWeek> {
  const week = Object.assign(await inventWeek(page), { cupboard }, set);
  await page.goto(`/shop/?id=${SOUP}`);
  await signIn(page);
  return week;
}

test('what may be at home is apart from what to buy, and waits for somebody to look', async ({
  page,
}) => {
  const week = await openShop(page);
  const toCheck = group(page, 'Check the cupboard');
  await expect(toCheck).toContainText('1200 ml stock');
  await expect(toCheck).toContainText('Bouillon, Example, 500ml, 2 of them');
  await expect(toCheck).toContainText('Date on the lid: Nov 2030, now past');
  await expect(
    toCheck.getByRole('link', { name: 'Change what is in the cupboard' }),
  ).toHaveAttribute('href', '/cupboard/');
  await expect(group(page, 'To buy')).not.toContainText('stock');
  await expect(
    page.getByText('1 thing to look for in the cupboard first, not added yet.'),
  ).toBeVisible();
  await expectSoundScreen(page);
  await button(page, /^Add \d+ new to Reminders/).click();
  await expect(page.getByLabel('The list, to copy')).not.toHaveValue(/stock/);

  await button(page, 'We have it: 1200 ml stock').click();
  await expect(group(page, 'In the house')).toContainText('1200 ml stock');
  await expect(toCheck).toHaveCount(0);
  expect([...week.have]).toEqual([`${SOUP}/stock-ml`]);
});

test('what is not there after all goes with what to buy', async ({ page }) => {
  const week = await openShop(page);
  await button(page, 'Buy it: 1200 ml stock').click();
  await expect(group(page, 'To buy')).toContainText('1200 ml stock');
  await expect(group(page, 'Check the cupboard')).toHaveCount(0);
  expect([...week.have]).toEqual([]);
});

test('it is never used in one tap when somebody eating has a need', async ({ page }) => {
  const week = await openShop(page, { eating: NEEDS });
  await expect(page.getByText('Nobody has checked Bouillon for gluten.')).toBeVisible();
  await button(page, 'We have it: 1200 ml stock').click();
  await expect(page.getByText('Read the packet or the label first.')).toBeVisible();
  await expectSoundScreen(page);
  expect(week.changes).toEqual([]);
  const asked = page.waitForRequest((request) => request.method() === 'PUT');
  await button(page, 'I’ve checked, we have it').click();
  expect((await asked).postDataJSON()).toMatchObject({
    mark: 'use-cupboard',
    checked: ['gluten'],
  });
});
