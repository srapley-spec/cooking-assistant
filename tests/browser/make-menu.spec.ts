/** Making a menu from the dishes there are, and changing one. */
import { expect, test, type Page } from '@playwright/test';
import type { Menu } from '@cooking-assistant/core';
import { categories, menu, recipes } from '../fixtures/index.ts';
import { agreed, signedInWith, type ContractWorker } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const SOUP = recipes['example-soup']?.name ?? '';
const ROAST = recipes['example-roast']?.name ?? '';
const NEW = '/menu/edit/';
const CHANGE = `${NEW}?id=${menu.id}`;

test.skip(({ viewport }) => viewport?.height === 640, 'The kitchen wall shows only the cook.');

const store = (worker: ContractWorker, stored: Menu | null) =>
  worker.answer('library-read', {
    status: 200,
    body: {
      v: 1,
      recipes: {},
      menus: stored ? { [stored.id]: stored } : {},
      categories: { ...categories, typeOfMeal: [...categories.typeOfMeal, 'Puddings'] },
    },
  });

const course = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const save = (page: Page) => page.getByRole('button', { name: 'Save the menu' });
const nameBox = (page: Page) => page.getByLabel('Name of the menu');

async function addTo(page: Page, name: string, dish: string) {
  await page.getByRole('button', { name: `Add a dish to ${name}` }).click();
  await page.getByRole('button', { name: `Add ${dish} to ${name}` }).click();
}

test('a menu is made from dishes in courses, and opens once it is saved', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto('/recipes/?view=menus');
  await page.getByRole('link', { name: 'Make a menu' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Make a menu');
  await expect(save(page)).toBeDisabled();
  await nameBox(page).fill('Easter lunch');
  await expect(page.getByText('Add at least one dish.')).toBeVisible();
  await addTo(page, 'Starter', SOUP);
  await addTo(page, 'Main', ROAST);
  await page.getByLabel('Search your recipes for Main').fill(SOUP);
  await expect(course(page, 'Main').getByText('Already on this menu: ')).toContainText(SOUP);
  await page.getByLabel('Another course').fill('Cheese');
  await page.getByRole('button', { name: 'Add course' }).click();
  await expect(course(page, 'Cheese')).toBeVisible();
  await expectSoundScreen(page);
  expect(worker.sentTo('POST', '/menus')).toEqual([]);

  await save(page).click();
  await expect(page).toHaveURL('/menu/?id=easter-lunch');
  expect(worker.sentTo('POST', '/menus')).toEqual([
    {
      v: 1,
      id: 'easter-lunch',
      name: 'Easter lunch',
      courses: [
        { id: 'starter', name: 'Starter', dishes: ['example-soup'] },
        { id: 'main', name: 'Main', dishes: ['example-roast'] },
      ],
    },
  ]);
});

test('a course called Puddings starts with the puddings', async ({ page }) => {
  const worker = await signedInWith(page);
  store(worker, null);
  await page.goto(NEW);
  await page.getByRole('button', { name: 'Add a dish to Puddings' }).click();
  await expect(
    course(page, 'Puddings').getByRole('button', { name: 'Puddings', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(course(page, 'Puddings').getByText('Nothing matches.')).toBeVisible();
  await course(page, 'Puddings').getByRole('button', { name: 'All', exact: true }).click();
  await expect(page.getByRole('button', { name: `Add ${SOUP} to Puddings` })).toBeVisible();
});

test('a saved menu is changed from its own screen', async ({ page }) => {
  const worker = await signedInWith(page);
  store(worker, menu);
  await page.goto(`/menu/?id=${menu.id}`);
  await page.getByRole('link', { name: 'Change this menu' }).click();
  await expect(nameBox(page)).toHaveValue(menu.name);
  await page.getByRole('button', { name: `Take off: ${SOUP}` }).click();
  await page.getByRole('button', { name: 'Remove course: Starter' }).click();
  await page.getByRole('button', { name: 'Yes, remove it' }).click();
  await save(page).click();
  await expect(page).toHaveURL(`/menu/?id=${menu.id}`);
  expect(worker.sentTo('PUT', `/menus/${menu.id}`)).toEqual([
    { ...menu, courses: menu.courses.slice(1) },
  ]);
});

test('leaving and coming back loses nothing, and it can all be undone', async ({ page }) => {
  await signedInWith(page);
  await page.goto(NEW);
  await nameBox(page).fill('Easter lunch');
  await addTo(page, 'Main', ROAST);
  await page.goto('/recipes/');
  await page.goto(NEW);
  await expect(page.getByText('These are your changes from before')).toBeVisible();
  await expect(nameBox(page)).toHaveValue('Easter lunch');
  await expect(course(page, 'Main').getByText(ROAST)).toBeVisible();
  await page.getByRole('button', { name: 'Undo all changes' }).click();
  await page.getByRole('button', { name: 'Yes, undo them all' }).click();
  await expect(nameBox(page)).toHaveValue('');
  await page.reload();
  await expect(nameBox(page)).toHaveValue('');
});

test('somebody else’s newer menu is shown, not written over', async ({ page }) => {
  const worker = await signedInWith(page);
  store(worker, menu);
  await page.goto(CHANGE);
  await nameBox(page).fill('My name for it');
  store(worker, { ...menu, name: 'Their name for it' });
  await save(page).click();
  await expect(page.getByText('Somebody saved this menu after')).toBeVisible();
  await expect(nameBox(page)).toHaveValue('Their name for it');
  expect(worker.sentTo('PUT', `/menus/${menu.id}`)).toEqual([]);
});

test('nothing can be typed while a menu is being saved, and it is forgotten here once it is', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  const answered = Promise.withResolvers<undefined>();
  await page.route('**/api/v1/menus', async (route) => {
    await answered.promise;
    await route.fallback();
  });
  await page.goto(NEW);
  await nameBox(page).fill('First name');
  await addTo(page, 'Main', ROAST);
  await save(page).click();
  const saving = page.getByText('Saving the menu');
  await expect(saving).toBeVisible();
  await nameBox(page).evaluate((box) => {
    (box as unknown as { focus: () => void }).focus();
  });
  await page.keyboard.type('Second name');
  await expect(page.locator('input').first()).toHaveValue('First name');
  answered.resolve(undefined);
  await expect(page).toHaveURL('/menu/?id=first-name');
  expect(worker.sentTo('POST', '/menus')).toMatchObject([{ name: 'First name' }]);
  await page.goto(NEW);
  await expect(nameBox(page)).toHaveValue('');
});

/** What a browser says when Back returns to a page it kept as it was left. Chromium here loads it. */
const comeBack = (page: Page) =>
  page.evaluate("dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))");

test('changes not saved are still there when Back returns to the page as it was left', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  store(worker, menu);
  for (const address of [CHANGE, NEW]) {
    await page.goto(address);
    await nameBox(page).fill('My long work');
    await comeBack(page);
    await expect(nameBox(page)).toHaveValue('My long work');
    await expect(nameBox(page)).toBeEditable();
    await page.reload();
    await expect(nameBox(page)).toHaveValue('My long work');
  }
});

test('coming back after a save opens the page afresh, and not locked', async ({ page }) => {
  const worker = await signedInWith(page);
  store(worker, menu);
  await page.goto(CHANGE);
  await nameBox(page).fill('Sunday lunch');
  // An answer with nothing in it opens no page, so this one stays as it was left.
  await page.route('**/menu/?id=*', (route) => route.fulfill({ status: 204 }));
  const left = page.waitForRequest('**/menu/?id=*');
  await save(page).click();
  await left;
  await expect(page.getByText('Saving the menu')).toBeVisible();
  store(worker, { ...menu, name: 'Sunday lunch' });
  await comeBack(page);
  await expect(save(page)).toBeVisible();
  await expect(nameBox(page)).toHaveValue('Sunday lunch');
  await expect(page.locator('[inert]')).toHaveCount(0);
  await expect(page.getByText('your changes from before')).toHaveCount(0);
});

test('when what is stored cannot be reached it says so, and changes kept here are not lost', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  store(worker, { ...menu, name: 'Saved since the build' });
  await page.goto(CHANGE);
  await nameBox(page).fill('My long work');
  worker.answer('library-read', { status: 503, body: agreed('drafts-confirm', 'unavailable') });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(nameBox(page)).toHaveCount(0);
  await expect(page.getByText('Somebody saved this menu')).toHaveCount(0);
  store(worker, { ...menu, name: 'Saved since the build' });
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(nameBox(page)).toHaveValue('My long work');
});

test('a menu somebody saved while changes waited here is shown as theirs, and said once', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  store(worker, menu);
  await page.goto(CHANGE);
  await nameBox(page).fill('My name for it');
  store(worker, { ...menu, name: 'Their name for it' });
  await page.reload();
  await expect(page.getByText('Somebody saved this menu after')).toBeVisible();
  await expect(nameBox(page)).toHaveValue('Their name for it');
  await page.reload();
  await expect(nameBox(page)).toHaveValue('Their name for it');
  await expect(page.getByText('Somebody saved this menu after')).toHaveCount(0);
});

test('a new menu whose id somebody has just taken asks for another name', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto(NEW);
  await nameBox(page).fill('Easter lunch');
  await addTo(page, 'Main', ROAST);
  store(worker, { ...menu, id: 'easter-lunch', name: 'Easter lunch' });
  await save(page).click();
  await expect(page.getByText('There is already a menu like this.')).toBeVisible();
  await expect(nameBox(page)).toHaveValue('Easter lunch');
  expect(worker.sentTo('POST', '/menus')).toEqual([]);
});

test('if it cannot be saved it says so, and nothing made is lost', async ({ page }) => {
  const worker = await signedInWith(page);
  worker.answer('menus-add', 'invalid');
  await page.goto(NEW);
  await nameBox(page).fill('Easter lunch');
  await addTo(page, 'Main', ROAST);
  await save(page).click();
  await expect(page.getByText('a timer must be longer than 0 minutes')).toBeVisible();
  await expect(nameBox(page)).toHaveValue('Easter lunch');
  await expect(save(page)).toBeEnabled();
});

test('Home and Week lead to making a menu', async ({ page }) => {
  await signedInWith(page);
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Make a menu' })).toHaveAttribute('href', NEW);
  await page.getByRole('link', { name: 'All menus' }).click();
  await expect(page.getByRole('link', { name: `Open the menu: ${menu.name}` })).toBeVisible();
  await page.goto('/week/');
  await page
    .getByRole('button', { name: /^Add a meal/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'A menu', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Make a menu' })).toHaveAttribute('href', NEW);
});
