import { expect, test } from '@playwright/test';
import { inventHousehold } from './invented-home.ts';
import { cards, fit, place, swipe } from './cards.ts';

test.beforeEach(({ page }) => inventHousehold(page, false));

/** A device so slow that the track stops half way to where it was sent, for longer than a swipe takes to settle. */
const PAUSES_ON_THE_WAY = `
  const scrollTo = Element.prototype.scrollTo;
  Element.prototype.scrollTo = function (to) {
    if (to?.behavior !== 'smooth') return scrollTo.call(this, to);
    scrollTo.call(this, { left: (this.scrollLeft + to.left) / 2, behavior: 'instant' });
    setTimeout(() => scrollTo.call(this, { left: to.left, behavior: 'instant' }), 600);
  };
`;

test('where the track pauses on its way to a card is not taken for a swipe', async ({ page }) => {
  await page.addInitScript(PAUSES_ON_THE_WAY);
  await page.goto('/recipes/?as=cards&view=dishes');
  await expect(place(page)).toHaveText(/^1 of /);
  await swipe(page, 0.8);
  await expect(place(page)).toHaveText(/^2 of /);
  await swipe(page, 0.8);
  await expect(place(page)).toHaveText(/^3 of /);
  await page.getByRole('button', { name: 'All dishes: remove' }).click();
  await expect(place(page)).toHaveText(/^1 of /);
  await page.waitForTimeout(400);
  await expect(page).toHaveURL('/recipes/?as=cards');
  await expect.poll(async () => (await fit(page)).offCentre).toBeLessThanOrEqual(1);
});

test('Previous pressed while the track is still on its way to the next card goes back', async ({
  page,
}) => {
  await page.goto('/recipes/?as=cards');
  await expect(place(page)).toHaveText(/^1 of /);
  await cards(page).getByRole('button', { name: 'Next' }).click();
  await cards(page).getByRole('button', { name: 'Previous' }).click();
  await expect(place(page)).toHaveText(/^1 of /);
  await page.waitForTimeout(600);
  await expect(place(page)).toHaveText(/^1 of /);
  expect((await fit(page)).offCentre).toBeLessThanOrEqual(1);
});
