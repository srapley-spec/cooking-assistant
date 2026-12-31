import { expect, test } from '@playwright/test';
import { inventFrame } from './app-frame.ts';
import { inventCook, inventWorker, signIn } from './invented-cook.ts';
import { expectSoundScreen } from './screen.ts';

const [first, second] = inventCook().steps.map(({ text }) => text) as [string, string];
const COOK_TARGET = 64;

test.use({ timezoneId: 'Europe/London' });

test('the current and next step are shown, and the whole screen fits', async ({ page }) => {
  await inventWorker(page);
  await page.goto('/now/');
  await signIn(page);
  const current = page.getByRole('region', { name: 'Current step' });
  await expect(current.getByRole('heading')).toHaveText(first);
  await expect(current).toContainText('14:47');
  await expect(current).toContainText('Due now');
  await expect(current).toContainText('2 tbsp example oil');
  const next = page.getByRole('region', { name: 'Next step' });
  await expect(next).toContainText(second);
  await expect(next).toContainText('15:05');
  await expect(page.getByText('About 14:59 to reach 48°C')).toBeVisible();
  const done = await page.getByRole('button', { name: 'Done', exact: true }).boundingBox();
  expect(done?.height).toBeGreaterThanOrEqual(COOK_TARGET);
  if (test.info().project.name.endsWith('homeview')) {
    // Nobody scrolls a screen on the kitchen wall.
    const spare = await page
      .locator('html')
      .evaluate(({ clientHeight, scrollHeight }) => clientHeight - scrollHeight);
    expect(spare).toBe(0);
  }
  await expectSoundScreen(page);
});

test('Done moves on to the next step, and can be undone', async ({ page }) => {
  const worker = await inventWorker(page);
  // A mark shows at once and is sent after, so the screen can be ahead of the Worker.
  const sent = () => worker.marks.map(({ mark }) => mark);
  await page.goto('/now/');
  await signIn(page);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByText('Nothing to do until 15:05.')).toBeVisible();
  await page.getByRole('button', { name: /^Undo done/ }).click();
  await expect(page.getByRole('region', { name: 'Current step' })).toContainText(first);
  await expect.poll(sent).toEqual(['done', 'undo']);
  expect(worker.marks[0]?.path).toContain(encodeURIComponent(inventCook().steps[0]?.id ?? ''));
});

test('a tap with no signal is kept, shown, and sent the next time the Worker is heard', async ({
  page,
}) => {
  const worker = await inventWorker(page);
  await page.goto('/now/');
  await signIn(page);
  await expect(page.getByText(first)).toBeVisible();
  worker.online = false;
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByText('Nothing to do until 15:05.')).toBeVisible();
  expect(worker.marks).toEqual([]);
  worker.online = true;
  worker.tell();
  await expect.poll(() => worker.marks.map(({ mark }) => mark)).toEqual(['done']);
});

test('it follows changes made elsewhere, and says when the cook is over', async ({ page }) => {
  const worker = await inventWorker(page);
  await page.goto('/now/');
  await signIn(page);
  await expect(page.getByText(first)).toBeVisible();
  worker.cook = { ...inventCook(), now: '2027-01-03T15:50:00+00:00', finished: true };
  worker.tell();
  await expect(page.getByText('This cook has finished.')).toBeVisible();
});

test('with nothing cooking it says so', async ({ page }) => {
  const worker = await inventWorker(page);
  worker.cook = null;
  await page.goto('/now/');
  await signIn(page);
  await expect(page.getByText('Nothing is cooking.')).toBeVisible();
  await expectSoundScreen(page);
});

test('in the app, a cook that cannot be reached never clears the alerts for it', async ({
  page,
}) => {
  const worker = await inventWorker(page);
  const asked = await inventFrame(page);
  const told = () => asked('cook.active');
  await page.goto('/now/');
  await signIn(page);
  await expect(page.getByText(first)).toBeVisible();
  await expect.poll(told).toEqual([{ active: true }]);

  worker.online = false;
  await page.reload();
  // The device shows the cook it has kept, so it says once more that one is under way.
  await expect(page.getByRole('status').first()).toContainText('Not connected since');
  await expect.poll(told).toEqual([{ active: true }, { active: true }]);

  worker.online = true;
  worker.cook = null;
  await expect(page.getByText('Nothing is cooking.')).toBeVisible();
  await expect.poll(() => told().at(-1)).toEqual({ active: false });
});

test('a wrong code is refused in plain words', async ({ page }) => {
  await inventWorker(page);
  await page.goto('/sign-in/');
  await expectSoundScreen(page);
  await page.getByLabel('Household code').fill('wrong');
  await page.getByLabel('Name for this device').fill('Example screen');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('status')).toHaveText('That is not the household code.');
});

test('the device stays signed in when the page is opened again', async ({ page }) => {
  await inventWorker(page);
  await page.goto('/now/');
  await signIn(page);
  await expect(page.getByText(first)).toBeVisible();
  await page.reload();
  await expect(page.getByText(first)).toBeVisible();
});

test('after signing in, Back goes to the page before it and not to the code again', async ({
  page,
}) => {
  await inventWorker(page);
  await page.goto('/recipes/');
  await page.goto('/sign-in/');
  await signIn(page);
  await expect(page).toHaveURL('/');
  await page.goBack();
  await expect(page).toHaveURL('/recipes/');
});
