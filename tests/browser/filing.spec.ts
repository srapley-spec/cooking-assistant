/** Filing a saved recipe again and giving it a heart, wherever its card is drawn. */
import { expect, test, type Page } from '@playwright/test';
import { categories, recipes } from '../fixtures/index.ts';
import { agreed, signedInWith, type ContractWorker } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const ID = 'example-soup';
const NAME = recipes[ID]?.name ?? '';
const FILING = `/recipes/${ID}/filing`;
const isWide = () => !test.info().project.name.endsWith('phone');

/** On a phone a card is a page of its own; elsewhere it opens beside the list. */
const openCard = (page: Page) =>
  page.goto(isWide() ? `/recipes/?view=dishes&open=${ID}` : `/recipes/${ID}`);

const change = (page: Page) => page.getByRole('button', { name: 'Change where it is filed' });
const save = (page: Page) => page.getByRole('button', { name: 'Save where it is filed' });

/** The card's own chips. The list beside it on an iPad has filters with the same names. */
const chips = (page: Page, list: string) => page.getByRole('group', { name: list }).last();

const heartsSent = (worker: ContractWorker) => worker.sentTo('POST', '/hearts');

test('a saved recipe is filed again from its card, under a new name too', async ({ page }) => {
  const worker = await signedInWith(page);
  await openCard(page);
  await expect(page.getByText('Filed under: Lunch')).toBeVisible();
  await change(page).click();
  await chips(page, 'Type of meal').getByRole('button', { name: 'Lunch' }).click();
  await chips(page, 'Time of year').getByRole('button', { name: 'Winter' }).click();
  await page.getByRole('button', { name: 'Something else: Type of meal' }).click();
  await page.getByLabel('Another type of meal').fill('Picnic');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(chips(page, 'Type of meal').getByRole('button', { name: 'Picnic' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expectSoundScreen(page);
  expect(worker.sentTo('PUT', FILING)).toEqual([]);

  await save(page).click();
  await expect(page.getByText('Filed under: Picnic · Winter')).toBeVisible();
  await expect(save(page)).toHaveCount(0);
  expect(worker.sentTo('PUT', FILING)).toEqual([
    { typeOfMeal: ['Picnic'], timeOfYear: ['Winter'] },
  ]);
});

test('the list beside the card follows at once, and so do its filters', async ({ page }) => {
  test.skip(!isWide(), 'a phone has no list beside the card');
  await signedInWith(page);
  await openCard(page);
  await change(page).click();
  await page.getByRole('button', { name: 'Something else: Type of meal' }).click();
  await page.getByLabel('Another type of meal').fill('Picnic');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await save(page).click();
  await expect(page.getByRole('link', { name: new RegExp(`^${NAME}`) })).toContainText('Picnic');
  await page
    .getByRole('group', { name: 'Type of meal' })
    .getByRole('button', { name: 'Picnic' })
    .click();
  await expect(page.getByRole('link', { name: new RegExp(`^${NAME}`) })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Example roast/ })).toHaveCount(0);
});

test('a recipe filed under a new name on another device is found by it at once', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  const soup = { ...recipes[ID], typeOfMeal: ['Picnic'] };
  worker.answer('library-read', {
    status: 200,
    body: {
      v: 1,
      recipes: { [ID]: soup },
      menus: {},
      categories: { ...categories, typeOfMeal: [...categories.typeOfMeal, 'Picnic'] },
    },
  });
  await page.goto('/recipes/?view=dishes');
  await page
    .getByRole('group', { name: 'Type of meal' })
    .getByRole('button', { name: 'Picnic' })
    .click();
  await expect(page.getByRole('link', { name: new RegExp(`^${NAME}`) })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Example roast/ })).toHaveCount(0);
});

test('if it cannot be saved it says so, and what was chosen is still there', async ({ page }) => {
  const worker = await signedInWith(page);
  worker.answer('recipes-file', { status: 503, body: agreed('drafts-confirm', 'unavailable') });
  await openCard(page);
  await change(page).click();
  const dinner = chips(page, 'Type of meal').getByRole('button', { name: 'Dinner' });
  await dinner.click();
  await save(page).click();
  await expect(page.getByText('Something went wrong')).toBeVisible();
  await expect(dinner).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Filed under: Lunch')).toBeVisible();
});

test('a heart is given from the card', async ({ page }) => {
  const worker = await signedInWith(page);
  await openCard(page);
  const hearts = page.getByRole('group', { name: `Hearts for ${NAME}` }).getByRole('button');
  const first = hearts.first();
  const was = await first.getAttribute('aria-pressed');
  await first.click();
  await expect(first).toHaveAttribute('aria-pressed', String(was !== 'true'));
  expect(heartsSent(worker)).toEqual([
    expect.objectContaining({ target: { level: 'recipe', id: ID }, on: was !== 'true' }),
  ]);
});

test('somebody who does not sign in has a heart too, and a picture in place of a name', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  await openCard(page);
  const hearts = page.getByRole('group', { name: `Hearts for ${NAME}` });
  await expect(hearts.getByRole('button')).toHaveCount(3);
  // One of the three has not chosen a picture, so their initial stands in for it.
  await expect(hearts.locator('img')).toHaveCount(2);
  await expect(hearts).toHaveText(/^Who loves it\?L$/);
  for (const face of await hearts.locator('img').all()) {
    await expect(face).toHaveCSS('filter', 'none');
    await expect(face).toHaveCSS('opacity', '1');
  }
  const theirs = hearts.getByRole('button', { name: 'Kit loves it' });
  await theirs.click();
  await expect(theirs).toBeEnabled();
  expect(heartsSent(worker)).toEqual([expect.objectContaining({ by: 'kit' })]);
  await expectSoundScreen(page);
});

test('while one heart is being saved the others wait, so no tap is lost', async ({ page }) => {
  await signedInWith(page);
  let letGo: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    letGo = resolve;
  });
  await page.route('**/api/v1/hearts', async (route) => {
    if (route.request().method() === 'POST') await held;
    return route.fallback();
  });
  await openCard(page);
  const first = page.getByRole('button', { name: 'Sam loves it' });
  await first.press('Enter');
  const other = page.getByRole('button', { name: 'Laura loves it' });
  await expect(other).toBeDisabled();
  await expect(first).toBeFocused();
  letGo();
  await expect(other).toBeEnabled();
});

test('somebody not signed in sees the card alone, and nothing private is asked for', async ({
  page,
}) => {
  const asked: string[] = [];
  await page.route('**/api/v1/**', (route) => {
    asked.push(route.request().url());
    return route.abort();
  });
  let catalogues = 0;
  page.on('request', (request) => {
    if (request.url().endsWith('/data/catalogue.json')) catalogues += 1;
  });
  await openCard(page);
  await expect(page.getByRole('heading', { name: NAME })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(change(page)).toHaveCount(0);
  await expect(page.getByRole('group', { name: /^Hearts/ })).toHaveCount(0);
  expect(asked).toEqual([]);
  // The list on an iPad needs the recipes; a recipe's own page does not.
  expect(catalogues).toBe(isWide() ? 1 : 0);
});

test('as a card to swipe through, a recipe has its heart and its filing after the recipe', async ({
  page,
}) => {
  await signedInWith(page);
  await page.goto(`/recipes/?as=cards&open=${ID}`);
  const card = page.getByRole('group', { name: new RegExp(`: ${NAME}$`) });
  const filed = card.getByText('Filed under: Lunch');
  await expect(filed).toBeVisible();
  const source = await card.getByText('Where it came from').boundingBox();
  expect((await filed.boundingBox())?.y).toBeGreaterThan(source?.y ?? Infinity);
  await card.getByRole('button', { name: 'Change where it is filed' }).click();
  await expect(card.getByRole('button', { name: 'Save where it is filed' })).toBeVisible();
  await expectSoundScreen(page);
});

test('filing from a card never cuts off its top, and a card filed elsewhere stays until you move on', async ({
  page,
}) => {
  await signedInWith(page);
  await page.goto(`/recipes/?as=cards&meal=Lunch&open=${ID}`);
  const cards = page.getByRole('region', { name: 'Recipes as cards' });
  const card = cards.getByRole('group', { name: new RegExp(`: ${NAME}$`) });
  const where = cards.locator('.carousel__place');
  await expect(where).toHaveText(/^\d+ of \d+$/);
  const place = await where.textContent();
  const scrolledDown = () => page.evaluate(`document.querySelector('.carousel__track').scrollTop`);

  await card.getByRole('button', { name: 'Change where it is filed' }).click();
  await card.getByRole('button', { name: 'Something else: Type of meal' }).click();
  const another = card.getByLabel('Another type of meal');
  /** As in a browser that does not bring a field into view when it takes the keyboard. */
  await page.evaluate(`(() => {
    scrollTo(0, 0);
    document.querySelector('.carousel__track input[type=text]').focus({ preventScroll: true });
  })()`);
  await expect(another).toBeFocused();
  await expect(another).toBeInViewport();
  await another.fill('Picnic');
  await expect.poll(scrolledDown).toBe(0);
  await expect(another).toBeInViewport();
  await card.getByRole('button', { name: 'Add', exact: true }).click();
  await card
    .getByRole('group', { name: 'Type of meal' })
    .getByRole('button', { name: 'Lunch' })
    .click();
  await card.getByRole('button', { name: 'Save where it is filed' }).click();

  await expect(card.getByText('Filed under: Picnic')).toBeVisible();
  await expect(card).not.toHaveAttribute('inert');
  await expect(where).toHaveText(place ?? '');
  await expect.poll(scrolledDown).toBe(0);
});
