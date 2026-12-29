import { expect, test, type Page } from '@playwright/test';
import { menu, recipes } from '../fixtures/index.ts';
import { inventHousehold } from './invented-home.ts';
import { expectSoundScreen } from './screen.ts';

const nameOf = (id: string): string => recipes[id]?.name ?? '';
const soup = nameOf('example-soup');
const roast = nameOf('example-roast');
const butter = nameOf('example-butter');

const row = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(`^${name}`) });
/** The iPad and the HomeView are wide enough for the list and the recipe together. */
const isWide = () => !test.info().project.name.endsWith('phone');

test.beforeEach(({ page }) => inventHousehold(page, false));

test('it opens on every recipe, on a menu or not', async ({ page }) => {
  await page.goto('/recipes/');
  const all = page.getByRole('region', { name: 'All recipes, newest first' });
  await expect(all.getByRole('link')).toHaveCount(Object.keys(recipes).length);
  await expect(page.getByRole('button', { name: 'All recipes' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expectSoundScreen(page);
});

test('a search finds a recipe by where it is from and how it is filed, and a menu by its name', async ({
  page,
}) => {
  await page.goto('/recipes/');
  const search = page.getByLabel('Search by name, ingredient or source');
  await search.fill('invented lunch');
  await expect(row(page, soup)).toBeVisible();
  await expect(row(page, roast)).toHaveCount(0);
  await search.fill(menu.name);
  await page.getByRole('region', { name: 'Menus' }).getByRole('link').click();
  await expect(page).toHaveURL(`/menu/?id=${menu.id}`);
});

test('a menu holds its courses, and they hold their dishes', async ({ page }) => {
  await page.goto('/recipes/');
  await page.getByRole('button', { name: 'By menu' }).click();
  await expect(page.getByRole('heading', { name: menu.name })).toBeVisible();
  const starter = page.getByRole('button', { name: /^Starter/ });
  await expect(starter).toContainText('1 dish');
  await expect(row(page, soup)).toBeVisible();
  await starter.click();
  await expect(row(page, soup)).toBeHidden();
  await expect(row(page, roast)).toBeVisible();
  await expectSoundScreen(page);
});

test('a search finds a dish by an ingredient, says so when nothing matches, and stays in the address', async ({
  page,
}) => {
  await page.goto('/recipes/');
  const search = page.getByLabel('Search by name, ingredient or source');
  await search.fill('leeks');
  await expect(row(page, soup)).toBeVisible();
  await expect(row(page, roast)).toHaveCount(0);
  await page.reload();
  await expect(search).toHaveValue('leeks');
  await expect(row(page, roast)).toHaveCount(0);
  await search.fill('nothing like this');
  await expect(page.getByText('Nothing matches.')).toBeVisible();
});

test('parts have a list of their own, which says where each is used', async ({ page }) => {
  await page.goto('/recipes/');
  await page.getByRole('button', { name: 'All parts' }).click();
  await expect(row(page, butter)).toContainText(`Part of ${roast}`);
  await expect(page.getByRole('heading', { name: menu.name })).toHaveCount(0);
});

test('a filter narrows the list, and All brings it back', async ({ page }) => {
  await page.goto('/recipes/?view=dishes');
  const meals = page.getByRole('group', { name: 'Type of meal' });
  await meals.getByRole('button', { name: 'Lunch' }).click();
  await expect(row(page, roast)).toHaveCount(0);
  await meals.getByRole('button', { name: 'All' }).click();
  await expect(row(page, roast)).toBeVisible();
});

test('a recipe opens beside the list where there is room, and on its own page where not', async ({
  page,
}) => {
  await page.goto('/recipes/');
  await row(page, roast).click();
  if (isWide()) {
    await expect(page).toHaveURL('/recipes/?open=example-roast');
    await expect(row(page, roast)).toHaveAttribute('aria-current', 'true');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Recipes');
  } else {
    await expect(page).toHaveURL('/recipes/example-roast');
  }
  await expect(page.getByRole('heading', { name: roast })).toBeVisible();
});

test('if the recipes cannot be fetched it says so, and trying again works', async ({ page }) => {
  let online = false;
  await page.route('**/data/catalogue.json', (route) =>
    online ? route.fallback() : route.abort(),
  );
  await page.goto('/recipes/');
  await expect(page.getByRole('status')).toContainText('Something went wrong');
  online = true;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('region', { name: 'All recipes' })).toBeVisible();
});

test('a recipe can be added from the list of recipes', async ({ page }) => {
  await page.goto('/recipes/');
  await page.getByRole('link', { name: 'Add a recipe from a photo or a link' }).click();
  await expect(page).toHaveURL('/add/');
});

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
  await expect.poll(async () => Math.abs((await fit(page)).top)).toBeLessThanOrEqual(1);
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
  await page.getByRole('button', { name: 'All dishes' }).click();
  await expect(place(page)).toHaveText(/^1 of /);
  await swipe(page, 0.8);
  await expect(place(page)).toHaveText(/^2 of /);
  await expect(page).toHaveURL(/view=dishes&as=cards&open=/);
  await page.getByRole('button', { name: 'All recipes' }).click();
  await expect(place(page)).toHaveText(/^1 of /);
  await expect(page).toHaveURL('/recipes/?as=cards');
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
