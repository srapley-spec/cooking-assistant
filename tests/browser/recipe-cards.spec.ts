import { expect, test, type Page } from '@playwright/test';
import { recipes } from '../fixtures/index.ts';
import { inventHousehold } from './invented-home.ts';
import { expectSoundScreen } from './screen.ts';

const nameOf = (id: string): string => recipes[id]?.name ?? '';
const soup = nameOf('example-soup');
const roast = nameOf('example-roast');

test.beforeEach(({ page }) => inventHousehold(page, false));

/** The recipes as the list has them, by name, so that the cards can be checked against it. */
async function listedNames(page: Page): Promise<string[]> {
  const list = page.getByRole('region', { name: 'All recipes, newest first' });
  await expect(list.getByRole('link')).toHaveCount(Object.keys(recipes).length);
  return list.locator('.row__text > span:first-child').allTextContents();
}
const idOf = (name: string): string =>
  Object.values(recipes).find((recipe) => recipe.name === name)?.id ?? '';
const cards = (page: Page) => page.getByRole('region', { name: 'Recipes as cards' });
const place = (page: Page) => cards(page).getByRole('status');
const TRACK = '.carousel__track';
const track = (page: Page) => cards(page).locator(TRACK);
/** A swipe: the track is moved by part of its width and left to come to rest. */
const swipe = (page: Page, widths: number) =>
  page.evaluate(
    `(() => {
      const element = document.querySelector('${TRACK}');
      element.scrollBy({ left: element.clientWidth * ${widths} });
    })()`,
  );
/** What a finger does to the track besides move it. */
const finger = (page: Page, event: 'touchstart' | 'touchend') =>
  page.evaluate(
    `document.querySelector('${TRACK}').dispatchEvent(new Event('${event}', { bubbles: true }))`,
  );
/** Measured on the page: how the track and the card looked at sit. */
interface Fit {
  /** How far the card's middle is from the track's. */
  offCentre: number;
  trackHeight: number;
  cardHeight: number;
  /** Where the top of the carousel is on the screen. */
  top: number;
}
const fit = (page: Page): Promise<Fit> =>
  page.evaluate(
    `(() => {
      const track = document.querySelector('${TRACK}');
      const card = track.querySelector(':scope > :not([inert])');
      const [outer, inner] = [track, card].map((element) => element.getBoundingClientRect());
      return {
        offCentre: Math.abs(outer.left + outer.width / 2 - (inner.left + inner.width / 2)),
        trackHeight: outer.height,
        cardHeight: inner.height,
        top: track.closest('section').getBoundingClientRect().top,
      };
    })()`,
  );
/** At the top of the screen, give or take the little it keeps clear of the edge. */
const TOP_WITHIN = 16;
const atTop = async (page: Page): Promise<boolean> => {
  const { top } = await fit(page);
  return top >= 0 && top <= TOP_WITHIN;
};
const cardFor = (page: Page, name: string) =>
  cards(page).getByRole('group', { name: new RegExp(`: ${name}$`) });

test('the recipes can be gone through as cards, and the address keeps the place', async ({
  page,
}) => {
  await page.goto('/recipes/');
  const names = await listedNames(page);
  const [first = '', second = ''] = names;
  await page.getByRole('button', { name: 'Cards' }).click();
  await expect(page.getByRole('region', { name: 'All recipes, newest first' })).toHaveCount(0);
  await expect(place(page)).toHaveText(`1 of ${names.length}`);
  await expect(cardFor(page, first).getByRole('heading', { name: first })).toBeInViewport();
  await expect(cards(page).getByRole('button', { name: 'Previous' })).toBeDisabled();
  await expectSoundScreen(page);

  await cards(page).getByRole('button', { name: 'Next' }).click();
  await expect(place(page)).toHaveText(`2 of ${names.length}`);
  await expect(cardFor(page, second).getByRole('heading', { name: second })).toBeInViewport();
  await expect(cardFor(page, second).getByText('Where it came from')).toBeVisible();
  await expect(page).toHaveURL(`/recipes/?as=cards&open=${idOf(second)}`);

  await page.reload();
  await expect(place(page)).toHaveText(`2 of ${names.length}`);
  await expect(cardFor(page, second).getByRole('heading', { name: second })).toBeInViewport();
});

test('a swipe that comes to rest on another card moves to it, and the last has no next', async ({
  page,
}) => {
  await page.goto('/recipes/?as=cards');
  const total = Object.keys(recipes).length;
  await expect(place(page)).toHaveText(`1 of ${total}`);
  for (let at = 2; at <= total; at += 1) {
    await swipe(page, 0.8);
    await expect(place(page)).toHaveText(`${at} of ${total}`);
  }
  await expect(cards(page).getByRole('button', { name: 'Next' })).toBeDisabled();
  await track(page).press('ArrowRight');
  await expect(place(page)).toHaveText(`${total} of ${total}`);
  await track(page).press('ArrowLeft');
  await expect(place(page)).toHaveText(`${total - 1} of ${total}`);
  await expect(page).toHaveURL(/as=cards&open=/);
});

test('cards or a list is remembered on the device, and the address comes first', async ({
  page,
}) => {
  await page.goto('/recipes/');
  const pressed = (name: string) =>
    expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
  await pressed('List');
  await page.getByRole('button', { name: 'Cards' }).click();
  await page.goto('/recipes/');
  await pressed('Cards');
  await expect(cards(page)).toBeVisible();
  await page.goto('/recipes/?as=list');
  await pressed('List');
  await expect(cards(page)).toHaveCount(0);
  await page.goto('/recipes/');
  await pressed('Cards');
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page.goto('/recipes/');
  await pressed('List');
});

test('a filter narrows the cards as it does the list', async ({ page }) => {
  await page.goto('/recipes/?as=cards');
  await page
    .getByRole('group', { name: 'Type of meal' })
    .getByRole('button', { name: 'Lunch' })
    .click();
  await expect(cardFor(page, soup)).toBeVisible();
  await expect(cardFor(page, roast)).toHaveCount(0);
  await page.getByLabel('Search by name, ingredient or source').fill('nothing like this');
  await expect(page.getByText('Nothing matches.')).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
});

test('part of the way down a card, the next one starts at its top', async ({ page }) => {
  // Short enough that every card is taller than the screen, so there is somewhere to be put.
  const { width } = page.viewportSize() ?? { width: 0 };
  await page.setViewportSize({ width, height: 320 });
  await page.goto('/recipes/?as=cards');
  const total = Object.keys(recipes).length;
  await expect(place(page)).toHaveText(`1 of ${total}`);
  await page.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)');
  await expect(place(page)).not.toBeInViewport();
  await swipe(page, 0.8);
  await expect(place(page)).toHaveText(`2 of ${total}`);
  await expect.poll(() => atTop(page)).toBe(true);
});

test('holding still in the middle of a swipe is not the end of it', async ({ page }) => {
  await page.goto('/recipes/?as=cards');
  const total = Object.keys(recipes).length;
  await expect(place(page)).toHaveText(`1 of ${total}`);
  await finger(page, 'touchstart');
  await swipe(page, 0.8);
  await page.waitForTimeout(600);
  await expect(place(page)).toHaveText(`1 of ${total}`);
  await finger(page, 'touchend');
  await expect(place(page)).toHaveText(`2 of ${total}`);
});

test('the card looked at is in the middle, the track is as tall as it, and the others are out of reach', async ({
  page,
}) => {
  await page.goto('/recipes/?as=cards');
  const names = Object.values(recipes).map(({ name }) => name);
  await expect(place(page)).toHaveText(`1 of ${names.length}`);
  for (let at = 2; at <= 3; at += 1) {
    await cards(page).getByRole('button', { name: 'Next' }).click();
    await expect(place(page)).toHaveText(`${at} of ${names.length}`);
    await expect
      .poll(async () => {
        const { offCentre, trackHeight, cardHeight } = await fit(page);
        return Math.max(offCentre, Math.abs(trackHeight - cardHeight));
      })
      .toBeLessThanOrEqual(1);
    await expect(track(page).locator('> [inert]')).toHaveCount(names.length - 1);
    await expect(track(page).locator('> :not([inert])')).toHaveAttribute(
      'aria-label',
      new RegExp(`^${at} of `),
    );
  }
});

test('a swipe keeps what was chosen, and another choice starts at the first card', async ({
  page,
}) => {
  await page.goto('/recipes/?as=cards');
  await page.getByRole('button', { name: 'More ways to choose' }).click();
  await page.getByRole('button', { name: 'All dishes' }).click();
  await expect(place(page)).toHaveText(/^1 of /);
  await swipe(page, 0.8);
  await expect(place(page)).toHaveText(/^2 of /);
  await expect(page).toHaveURL(/view=dishes&as=cards&open=/);
  await page.getByRole('button', { name: 'All recipes' }).click();
  await expect(place(page)).toHaveText(/^1 of /);
  await expect(page).toHaveURL('/recipes/?as=cards');
});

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
  await page.getByRole('button', { name: 'All recipes' }).click();
  await expect(place(page)).toHaveText(/^1 of /);
  await page.waitForTimeout(400);
  await expect(page).toHaveURL('/recipes/?as=cards');
  await expect.poll(async () => (await fit(page)).offCentre).toBeLessThanOrEqual(1);
});

test('Next at the last card keeps the keyboard where it is', async ({ page }) => {
  await page.goto('/recipes/?as=cards');
  const total = Object.keys(recipes).length;
  const next = cards(page).getByRole('button', { name: 'Next' });
  await next.focus();
  for (let at = 2; at <= total; at += 1) {
    await page.keyboard.press('Enter');
    await expect(place(page)).toHaveText(`${at} of ${total}`);
  }
  await expect(next).toBeDisabled();
  await expect(next).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(place(page)).toHaveText(`${total} of ${total}`);
});

test('choosing Cards brings them to the top of the screen, and opening on them does not', async ({
  page,
}) => {
  const { width } = page.viewportSize() ?? { width: 0 };
  await page.setViewportSize({ width, height: 320 });
  await page.goto('/recipes/');
  await page.getByRole('button', { name: 'Cards' }).click();
  await expect(cards(page).getByText('Swipe a card sideways for the next one.')).toBeVisible();
  await expect.poll(() => atTop(page)).toBe(true);
  await page.goto('/recipes/');
  await expect(cards(page)).toBeAttached();
  expect(await page.evaluate('window.scrollY')).toBe(0);
});

test('where the top of the screen is covered, a move brings the buttons out from under it', async ({
  page,
}) => {
  const covered = 59;
  const { width } = page.viewportSize() ?? { width: 0 };
  await page.setViewportSize({ width, height: 320 });
  await page.goto('/recipes/?as=cards');
  await page.addStyleTag({ content: `html { scroll-padding-top: ${covered}px; }` });
  const total = Object.keys(recipes).length;
  await expect(place(page)).toHaveText(`1 of ${total}`);
  // The carousel's top is on the screen, but under what covers it.
  await page.evaluate(`scrollBy(0, ${(await fit(page)).top - covered / 2})`);
  await expect.poll(async () => (await fit(page)).top).toBeLessThan(covered);
  await swipe(page, 0.8);
  await expect(place(page)).toHaveText(`2 of ${total}`);
  await expect.poll(async () => (await fit(page)).top).toBeGreaterThanOrEqual(covered);
});

test('under an iPhone clock, the cards arrive and move clear of it', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can cover the edges.');
  const clock = 59;
  const { width } = page.viewportSize() ?? { width: 0 };
  await page.setViewportSize({ width, height: 420 });
  await page.goto('/recipes/');
  const tools = await page.context().newCDPSession(page);
  await tools.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: clock } });
  await page.getByRole('button', { name: 'Cards' }).click();
  await expect.poll(async () => (await fit(page)).top).toBeGreaterThanOrEqual(clock);
  await page.evaluate(`scrollBy(0, ${clock / 2})`);
  await expect.poll(async () => (await fit(page)).top).toBeLessThan(clock);
  await swipe(page, 0.8);
  await expect(place(page)).toHaveText(/^2 of /);
  await expect.poll(async () => (await fit(page)).top).toBeGreaterThanOrEqual(clock);
});
