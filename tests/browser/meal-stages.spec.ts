/** Moving between the stages of a meal without losing, saving or starting anything. */
import { expect, test } from '@playwright/test';
import { signIn } from './invented-cook.ts';
import { inventStore, mealChanges, PLAN } from './invented-store.ts';
import { inventWeek, LUNCH } from './invented-week.ts';
import { expectSoundScreen } from './screen.ts';

const MENU = '/menu/?id=example-lunch';

test.use({ timezoneId: 'Europe/London' });
test.skip(({ viewport }) => viewport?.height === 640, 'The kitchen wall shows only the cook.');

test('choices not saved yet are still there after looking at other stages', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto(`${MENU}&plan=${PLAN}`);
  await signIn(page);
  await page.getByRole('switch', { name: 'Example soup' }).click();
  const steps = page.getByRole('navigation', { name: 'Steps for this meal' });
  await steps.getByRole('link', { name: 'Plan' }).click();
  await expect(page.getByText(/changed under Choose is not saved/)).toBeVisible();
  await expectSoundScreen(page);
  expect(mealChanges(home)).toEqual([]);
  await steps.getByRole('link', { name: 'Choose' }).click();
  await expect(page.getByText('3 of 4 dishes chosen')).toBeVisible();
  await expect(page.getByText(/^These are your choices from before/)).toBeVisible();
  await page.getByRole('button', { name: /build the plan/ }).click();
  await page.waitForURL(/\/plan\//);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Eat at 13:30');
  await expect(page.getByText(/changed under Choose/)).toHaveCount(0);
});

test('choices made over an older save are not put over a newer one', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto(`${MENU}&plan=${PLAN}`);
  await signIn(page);
  await page.getByRole('switch', { name: 'Example soup' }).click();
  home.revision += 1;
  await page.reload();
  await expect(page.getByText(/^This meal was saved again/)).toBeVisible();
  await expect(page.getByText('4 of 4 dishes chosen')).toBeVisible();
});

test('each screen of a meal says which meal it is, which stage, and how far it has got', async ({
  page,
}) => {
  const week = await inventWeek(page);
  await page.goto(`/shop/?id=${LUNCH}`);
  await signIn(page);
  await expect(page.getByText('Sun 5 Jan · Example lunch')).toBeVisible();
  await expect(page.getByText('You are looking at Shop. This meal is planned.')).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('checkbox').first().click();
  await expect(
    page.getByText('You are on Shop, which is as far as this meal has got.'),
  ).toBeVisible();

  week.store.cook = { id: 'example-cook', state: 'finished' };
  await page.reload();
  await expect(page.getByText('You are looking at Shop. This meal has been cooked.')).toBeVisible();

  const wayOut = page.getByRole('main').getByRole('link', { name: 'Week', exact: true });
  await wayOut.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This week');
});

test('how far a meal has got is not claimed before the server answers, and the page stays put', async ({
  page,
}) => {
  await inventWeek(page);
  const server = Promise.withResolvers<undefined>();
  await page.route('**/plans/*/meal', async (route) => {
    await server.promise;
    await route.fallback();
  });
  await page.goto(`/shop/?id=${LUNCH}`);
  await signIn(page);
  await expect(page.getByRole('link', { name: 'Back to the plan' })).toBeVisible();
  await expect(page.getByText(/^You are on Shop\. Tap any stage/)).toBeVisible();
  await expect(page.getByText(/got as far as|is planned/)).toHaveCount(0);
  const title = page.getByRole('heading', { level: 1 });
  const before = await title.boundingBox();
  server.resolve(undefined);
  await expect(page.getByText(/This meal is planned\./)).toBeVisible();
  expect((await title.boundingBox())?.y).toBe(before?.y);
});

test('when who is coming is not saved, the choices stay with the meal that was', async ({
  page,
}) => {
  const home = await inventStore(page);
  Object.assign(home, { refuseWith: { status: 500, json: null }, refusing: /\/coming$/ });
  await page.goto(MENU);
  await page.getByRole('button', { name: /build the plan/ }).click();
  await signIn(page);
  await page.getByRole('button', { name: 'Robin' }).click();
  await page.getByRole('button', { name: /build the plan/ }).click();
  await expect(page.getByText('Something went wrong. Try again.')).toBeVisible();
  await expect(page).toHaveURL(`${MENU}&plan=${PLAN}`);

  const steps = page.getByRole('navigation', { name: 'Steps for this meal' });
  await steps.getByRole('link', { name: 'Plan' }).click();
  await expect(page.getByText(/changed under Choose is not saved/)).toBeVisible();
  await steps.getByRole('link', { name: 'Choose' }).click();
  await expect(page.getByText(/^These are your choices from before/)).toBeVisible();

  home.refuseWith = null;
  await page.getByRole('button', { name: /build the plan/ }).click();
  await page.waitForURL(/\/plan\//);
  expect(home.coming?.ids).toEqual(['robin']);
  // One meal, saved again: never a second one.
  expect(home.changes.filter((change) => change === 'POST /plans')).toHaveLength(1);
  // Nothing is left over to be offered for the next meal made from this menu.
  await page.goto(MENU);
  await expect(page.getByText(/^These are your choices/)).toHaveCount(0);
});

test('while a meal is cooked its plan leads back to the cook, and cannot start or move it', async ({
  page,
}) => {
  const home = await inventStore(page);
  home.cook = { id: 'example-cook', state: 'cooking' };
  await page.goto(`/plan/?id=${PLAN}`);
  await signIn(page);
  await expect(page.getByText(/does not change the cook that is running/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to the cook' })).toHaveAttribute(
    'href',
    `/cook/?id=${PLAN}`,
  );
  await expect(page.getByRole('button', { name: /start the cook/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /15 minutes later/ })).toHaveCount(0);
  await expectSoundScreen(page);
});

test('Back after saving a new meal returns to that meal, not to a fresh one', async ({ page }) => {
  await inventStore(page);
  await page.goto(MENU);
  await page.getByRole('button', { name: /build the plan/ }).click();
  await signIn(page);
  await page.getByRole('button', { name: /build the plan/ }).click();
  await page.waitForURL(/\/plan\//);
  await page.goBack();
  await expect(page).toHaveURL(`${MENU}&plan=${PLAN}`);
});

test('a recipe is read without leaving the meal', async ({ page }) => {
  await inventStore(page);
  await page.goto(MENU);
  await page.getByRole('button', { name: 'See the recipe: Example soup' }).click();
  await expect(page.getByText('Slice the leeks').first()).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Hide the recipe: Example soup' }).click();
  await expect(page.getByText('Slice the leeks')).toHaveCount(0);
});

test('stages of a meal nobody has planned say what will be there', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto('/debrief/?menu=example-lunch');
  await signIn(page);
  await expect(page.getByText('What will be here')).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('link', { name: 'Choose what to eat' }).click();
  await expect(page).toHaveURL(MENU);
  expect(mealChanges(home)).toEqual([]);
});
