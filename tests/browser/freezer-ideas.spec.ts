/** Asking what to cook with something in the freezer. */
import { expect, test, type Page } from '@playwright/test';
import { inventFreezer } from './invented-freezer.ts';
import { expectSoundScreen } from './screen.ts';

test.skip(({ viewport }) => viewport?.height === 640, 'The kitchen wall shows only the cook.');

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

test('ideas for something frozen start with it in the box, and nothing is sent', async ({
  page,
}) => {
  const { worker } = await inventFreezer(page);
  await page.goto('/freezer/');
  await button(page, /^Leeks/).click();
  await page.getByRole('link', { name: 'Get ideas', exact: true }).click();
  await expect(page).toHaveURL('/new-recipe/?freezer=leeks');
  await expect(page.getByRole('textbox')).toHaveValue('Leeks to use up from the freezer, 500g.');
  await expect(button(page, 'Suggest ideas')).toBeEnabled();
  expect(worker.sentTo('POST', '/assistant')).toEqual([]);
  await expectSoundScreen(page);
});

test('words already typed are not written over, and what was asked is not offered again', async ({
  page,
}) => {
  await inventFreezer(page);
  const { promise: held, resolve: answer } = Promise.withResolvers<null>();
  await page.route(/\/private\/freezer$/, async (route) => {
    await held;
    await route.fallback();
  });
  const arrives = () => page.waitForResponse(/\/private\/freezer$/);
  await page.goto('/new-recipe/?freezer=leeks');
  const box = page.getByRole('textbox');
  await box.fill('Something with eggs');
  const first = arrives();
  answer(null);
  await first;
  await expect(box).toHaveValue('Something with eggs');

  await box.fill('');
  await page.reload();
  await expect(box).toHaveValue('Leeks to use up from the freezer, 500g.');
  await button(page, 'Suggest ideas').click();
  await expect(button(page, 'Start again')).toBeEnabled();
  const second = arrives();
  await page.reload();
  await second;
  await expect(button(page, 'Start again')).toBeEnabled();
  await expect(box).toHaveValue('');
});
