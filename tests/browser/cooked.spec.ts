/** Whether a recipe has been cooked: on its card, in the list, and when a new one is saved. */
import type { Draft } from '@cooking-assistant/core';
import { expect, test, type Page } from '@playwright/test';
import { recipes } from '../fixtures/index.ts';
import { cards, place } from './cards.ts';
import { agreed, nobodyHasCooked, signedInWith } from './contract-worker.ts';
import { inventHousehold } from './invented-home.ts';
import { expectSoundScreen } from './screen.ts';

const ID = 'example-soup';
const NAME = recipes[ID]?.name ?? '';
const COOKED = `/recipes/${ID}/cooked`;
const NOT_COOKED = `/recipes/${ID}/not-cooked`;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const cookedIt = (page: Page) => button(page, 'We’ve cooked it');
const openFilter = (page: Page) => button(page, 'Filter').click();
const kinds = (page: Page) => page.getByRole('group', { name: 'Cooked or not' });
const listed = (page: Page, title: string) =>
  page.getByRole('region', { name: `${title}, newest first` }).getByRole('link');

async function withSoupToCook(page: Page) {
  const worker = await signedInWith(page);
  // Changed since the site was built, so it opens inside Recipes on a phone too.
  nobodyHasCooked(worker, [ID], { [ID]: { ...recipes[ID], serves: 7 } });
  return worker;
}

async function openSoup(page: Page) {
  const worker = await withSoupToCook(page);
  await page.goto(`/recipes/?open=${ID}`);
  await expect(cookedIt(page)).toBeVisible();
  return worker;
}

test('one tap marks a recipe as cooked, and undoing it puts the mark back', async ({ page }) => {
  const worker = await openSoup(page);
  await expectSoundScreen(page);
  await cookedIt(page).click();
  await expect(page.getByText('Marked as cooked just now.')).toBeVisible();
  expect(worker.sentTo('POST', COOKED)).toHaveLength(1);
  await expectSoundScreen(page);
  await expect(button(page, 'Undo')).toBeFocused();
  await button(page, 'Undo').click();
  await expect(cookedIt(page)).toBeVisible();
  expect(worker.sentTo('POST', NOT_COOKED)).toEqual([{ recipes: [ID] }]);
});

test('marked from among those not cooked yet, it stays open with Undo', async ({ page }) => {
  await withSoupToCook(page);
  await page.goto(`/recipes/?cooked=no&open=${ID}`);
  await cookedIt(page).click();
  await expect(button(page, 'Undo')).toBeVisible();
  await expect(page.getByRole('heading', { name: NAME })).toBeVisible();
});

test('a card says it too, and one just marked stays where it was, with Undo', async ({ page }) => {
  const worker = await signedInWith(page);
  nobodyHasCooked(worker, Object.keys(recipes));
  await page.goto(`/recipes/?as=cards&cooked=no&open=${ID}`);
  const card = cards(page).getByRole('group', { name: new RegExp(`: ${NAME}$`) });
  await expect(card.getByText('Not cooked yet')).toBeVisible();
  // The first status of all: each card has its own further down.
  const where = place(page).first();
  const before = await where.textContent();
  await card.getByRole('button', { name: 'We’ve cooked it' }).click();
  await expect(card.getByRole('button', { name: 'Undo' })).toBeFocused();
  await expect(card).not.toHaveAttribute('inert');
  await expect(where).toHaveText(before ?? '');
  await expectSoundScreen(page);
  await openFilter(page);
  // Once they move on it is no longer among those still to cook.
  const left = Object.keys(recipes).length - 1;
  await expect(kinds(page).getByRole('button', { name: 'Not cooked yet' })).toContainText(
    String(left),
  );
});

test('if it cannot be saved it says so, and the mark stays', async ({ page }) => {
  const worker = await openSoup(page);
  worker.answer('recipes-cooked', { status: 503, body: agreed('drafts-confirm', 'unavailable') });
  await cookedIt(page).click();
  await expect(page.getByText('Something went wrong')).toBeVisible();
  await expect(cookedIt(page)).toBeVisible();
});

test('a recipe cooked before can go back, from its own page too', async ({ page }) => {
  const worker = await signedInWith(page);
  nobodyHasCooked(worker, []);
  await page.goto(`/recipes/${ID}/`);
  await expect(page.getByText('Cooked', { exact: true })).toBeVisible();
  await expect(cookedIt(page)).toHaveCount(0);
  await button(page, 'Change to not cooked yet').click();
  await expect(cookedIt(page)).toBeVisible();
  expect(worker.sentTo('POST', NOT_COOKED)).toEqual([{ recipes: [ID] }]);
});

test('somebody not signed in is not told which are cooked, or offered to choose', async ({
  page,
}) => {
  await inventHousehold(page, false);
  await page.goto(`/recipes/${ID}/`);
  await expect(page.getByRole('heading', { name: NAME })).toBeVisible();
  await expect(page.getByText(/^(Cooked|Not cooked yet)$/)).toHaveCount(0);
  await expect(button(page, 'Change to not cooked yet')).toHaveCount(0);
  // An address somebody signed in sent them, which asks for what they can't be told.
  await page.goto('/recipes/?cooked=no');
  await expect(listed(page, 'All recipes')).toHaveCount(Object.keys(recipes).length);
  await openFilter(page);
  await expect(page.getByRole('group', { name: 'Time of year' })).toBeVisible();
  await expect(kinds(page)).toHaveCount(0);
  await expect(page.getByText(/^(Cooked|Not cooked yet)$/)).toHaveCount(0);
});

test('the list says which are cooked, and shows just one kind', async ({ page }) => {
  await withSoupToCook(page);
  await page.goto('/recipes/');
  const all = Object.keys(recipes).length;
  await expect(listed(page, 'All recipes')).toHaveCount(all);
  await expect(listed(page, 'All recipes').filter({ hasText: 'Not cooked yet' })).toHaveCount(1);
  await expectSoundScreen(page);
  await openFilter(page);
  await kinds(page).getByRole('button', { name: 'Not cooked yet 1 recipe' }).click();
  await expect(listed(page, 'Not cooked yet')).toHaveCount(1);
  await expect(page).toHaveURL(/cooked=no/);
  await page.reload();
  await expect(listed(page, 'Not cooked yet')).toContainText(NAME);
  await expect(button(page, 'Not cooked yet: remove')).toBeVisible();
  await openFilter(page);
  await kinds(page)
    .getByRole('button', { name: `Cooked ${all - 1} recipes`, exact: true })
    .click();
  await expect(listed(page, 'Cooked')).toHaveCount(all - 1);
});

test('the list starts on the first screen of a phone, not below it', async ({ page }) => {
  test.skip(!test.info().project.name.endsWith('phone'), 'only a phone is this short of room');
  await withSoupToCook(page);
  await page.goto('/recipes/');
  await expect(listed(page, 'All recipes').nth(2)).toBeInViewport({ ratio: 1 });
});

test('a new recipe is saved as not cooked yet, unless they say they cook it', async ({ page }) => {
  const worker = await signedInWith(page);
  const draft = agreed<Draft>('drafts-read');
  delete draft.example;
  worker.answer('drafts-read', { status: 200, body: draft });
  const save = () => button(page, 'I’ve checked it: save the recipe').click();
  const sent = () => worker.sentTo('POST', '/drafts/draft-1/confirm');
  await page.goto('/drafts/?id=draft-1');
  await expect(page.getByText('Saved as Not cooked yet')).toBeVisible();
  await save();
  await expect(page.getByText('Saved.')).toBeVisible();
  expect(sent()).toMatchObject([{ cooked: false }]);
  await page.goto('/drafts/?id=draft-1');
  await button(page, 'Edit the recipe').click();
  await expect(button(page, 'Not cooked yet')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'We already cook this').click();
  await expectSoundScreen(page);
  await save();
  await expect(page.getByText('Saved.')).toBeVisible();
  expect(sent()[1]).toMatchObject({ cooked: true });
});
