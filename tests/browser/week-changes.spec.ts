/** A week that changes while it is open: on this screen, on another device, or overnight. */
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './invented-cook.ts';
import { CONFLICT } from './invented-store.ts';
import { inventWeek, SOUP } from './invented-week.ts';

test.use({ timezoneId: 'Europe/London' });
test.skip(({ viewport }) => viewport?.height === 640, 'The kitchen wall shows only the cook.');

async function openWeek(page: Page, address = '/week/') {
  const week = await inventWeek(page);
  await page.goto(address);
  await signIn(page);
  return week;
}
const openAgain = (page: Page) =>
  page.evaluate('document.dispatchEvent(new Event("visibilitychange"))');

async function addSoup(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Add a meal for Wednesday' }).click();
  await page.getByRole('searchbox').fill('soup');
  await page.getByRole('button', { name: 'Add Example soup' }).click();
  await expect(page.getByText(/^Example soup added to Wednesday/)).toBeVisible();
}

/** Keeps requests waiting until they are let go. */
async function hold(page: Page, method: string, address: RegExp) {
  const { promise: held, resolve: release } = Promise.withResolvers<undefined>();
  await page.route(address, async (route) => {
    if (route.request().method() === method) await held;
    await route.fallback();
  });
  const asked = page.waitForRequest((one) => one.method() === method && address.test(one.url()));
  return { asked, release: () => release(undefined) };
}

test('the list beside the days follows a meal that is added or taken off', async ({ page }) => {
  test.skip(!test.info().project.name.endsWith('ipad'), 'A phone shows one at a time.');
  await openWeek(page);
  await expect(page.getByRole('checkbox', { name: /^9 leeks/ })).toBeVisible();
  await page.getByRole('button', { name: 'Remove: Example soup' }).click();
  await page.getByRole('button', { name: 'Remove Example soup' }).click();
  await expect(page.getByRole('checkbox', { name: /^4\.5 leeks/ })).toBeVisible();
  await addSoup(page);
  await expect(page.getByRole('checkbox', { name: /^6 leeks/ })).toBeVisible();
});

test('nothing is sent from a list that the meals have moved on from', async ({ page }) => {
  test.skip(!test.info().project.name.endsWith('ipad'), 'A phone shows one at a time.');
  await openWeek(page);
  const send = page.getByRole('button', { name: /to Reminders$/ });
  await expect(send).toBeEnabled();
  const list = await hold(page, 'GET', /\/shopping\?/);
  await page.getByRole('button', { name: 'Remove: Example soup' }).click();
  await page.getByRole('button', { name: 'Remove Example soup' }).click();
  await list.asked;
  await expect(send).toBeDisabled();
  list.release();
  await expect(send).toBeEnabled();
});

test('a week left open overnight starts on the new day', async ({ page }) => {
  const week = await openWeek(page);
  await expect(page.getByRole('heading', { name: 'Today · Saturday 4 January' })).toBeVisible();
  await page.clock.setFixedTime('2031-01-05T08:00:00Z');
  await openAgain(page);
  await expect(page.getByRole('heading', { name: 'Today · Sunday 5 January' })).toBeVisible();
  await expect(page.getByText('Sunday 5 January', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Add a meal for today' }).click();
  await page.getByRole('searchbox').fill('soup');
  await page.getByRole('button', { name: 'Add Example soup' }).click();
  await expect.poll(() => week.plans.at(-1)?.date).toBe('2031-01-05');
});

test('a second tick stays while the list is still coming back from the first', async ({ page }) => {
  await openWeek(page, '/week/?view=shopping');
  const butter = page.getByRole('checkbox', { name: /butter/ });
  await expect(butter).toBeVisible();
  const list = await hold(page, 'GET', /\/shopping\?/);
  await page.getByRole('checkbox', { name: /leeks/ }).click();
  await list.asked;
  const second = await hold(page, 'PUT', /\/shopping\//);
  await butter.click();
  list.release();
  // The first answer is in, and the second tick is still being saved.
  await second.asked;
  await page.evaluate('new Promise((drawn) => setTimeout(drawn, 100))');
  await expect(butter).toBeChecked();
  second.release();
  await expect(butter).toBeChecked();
});

test('nothing is sent until what was just ticked is saved', async ({ page }) => {
  await openWeek(page, '/week/?view=shopping');
  const send = page.getByRole('button', { name: /to Reminders$/ });
  await expect(send).toBeEnabled();
  const saving = await hold(page, 'PUT', /\/shopping\//);
  await page.getByRole('checkbox', { name: /leeks/ }).click();
  await saving.asked;
  await expect(send).toBeDisabled();
  saving.release();
  await expect(send).toHaveText('Add 10 new to Reminders');
  await expect(send).toBeEnabled();
});

test('undo goes away once somebody else has changed the meal', async ({ page }) => {
  const week = await openWeek(page);
  await addSoup(page);
  week.refuseWith = CONFLICT;
  await page.getByRole('button', { name: /^Undo/ }).click();
  await expect(page.getByRole('button', { name: /^Undo/ })).toHaveCount(0);
});

test('undo of a meal goes away once its food is on the Reminders list', async ({ page }) => {
  const week = await openWeek(page);
  await addSoup(page);
  await expect(page.getByRole('button', { name: /^Undo/ })).toBeVisible();
  week.sent.set(`${week.plans.at(-1)?.id}/leeks-count`, { quantity: 1.5 });
  await openAgain(page);
  await expect(page.getByRole('button', { name: /^Undo/ })).toHaveCount(0);
});

test('moving a meal says when choices for it are not saved yet', async ({ page }) => {
  await openWeek(page, `/menu/?plan=${SOUP}`);
  const unsaved = page.getByText(/^Something you changed under Choose is not saved yet/);
  await page.getByRole('button', { name: 'One more person' }).click();
  await page.goto('/week/');
  await page.getByRole('button', { name: 'Move: Example soup', exact: true }).click();
  await expect(unsaved).toBeVisible();
  await page.getByRole('button', { name: 'Move: Example lunch', exact: true }).click();
  await expect(unsaved).toHaveCount(0);
});
