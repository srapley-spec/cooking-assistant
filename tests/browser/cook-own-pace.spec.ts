import { omit, type CookState } from '@cooking-assistant/core';
import { expect, test, type Page } from '@playwright/test';
import ownPace from '../contracts/i2/states/own-pace.json' with { type: 'json' };
import { inventWorker, signIn } from './invented-cook.ts';
import { expectSoundScreen } from './screen.ts';

const SIMMER = 'Simmer the example soup on a low heat';
const COOL = 'Leave the example soup to cool a little';
const SERVE = 'Ladle the example soup into bowls';
/** Big enough for wet or floury hands (docs/test-plan.md). */
const COOK_TARGET = 64;

test.use({ timezoneId: 'Europe/London' });

/** Under the id the invented Worker answers for. */
const soup = (over: Partial<CookState> = {}): CookState => ({
  ...(ownPace as CookState),
  id: 'example-cook',
  ...over,
});

async function open(page: Page, cook = soup()) {
  const worker = await inventWorker(page);
  worker.cook = cook;
  await page.clock.install({ time: new Date(cook.now) });
  await page.goto('/cook/');
  await signIn(page);
  await expect(page.getByText(SIMMER).first()).toBeVisible();
  return worker;
}
const steps = (page: Page) => page.getByRole('list', { name: 'Steps' });
/** The steps themselves, and not the lists inside them. */
const rows = (page: Page) => steps(page).locator('> li');

test('one dish is one list to work down, with nothing to find first', async ({ page }) => {
  await open(page);
  await expect(rows(page)).toHaveCount(4);
  await expect(page.getByText('A timer runs only once you start it.')).toBeVisible();
  // No timetable, no clock time to start by, and nothing to open before a step can be ticked.
  await expect(page.getByRole('button', { name: /Show the steps/ })).toHaveCount(0);
  await expect(page.getByText('Temperatures and ovens')).toHaveCount(0);
  await expect(page.getByText(/Running late/)).toHaveCount(0);
  const done = page.getByRole('button', { name: `Done: ${SERVE}` });
  await expect(done).toBeVisible();
  expect((await done.boundingBox())?.height).toBeGreaterThanOrEqual(COOK_TARGET);
  await expectSoundScreen(page);
});

test('what to get out comes first, until something has been done', async ({ page }) => {
  const steps = (ownPace as CookState).steps.map((step) => ({
    ...omit(step, ['marked', 'startedAt', 'timeSet']),
    status: 'not-started' as const,
  }));
  const untouched = soup({ steps, alerts: [] });
  await open(page, untouched);
  await expect(page.getByText('1 example onion').first()).toBeVisible();
  await page.getByRole('button', { name: 'Hide what you need' }).click();
  await expect(page.getByRole('button', { name: 'Show all 1 thing you need' })).toBeVisible();
});

test('a step is ticked where it is, stays in the list, and can be taken back', async ({ page }) => {
  const worker = await open(page);
  await page.getByRole('button', { name: `Done: ${SERVE}` }).click();
  await expect.poll(() => worker.marks.map(({ mark }) => mark)).toEqual(['done']);
  await expect(rows(page)).toHaveCount(4);
  await steps(page).getByText(SERVE).click();
  await page.getByRole('button', { name: /^Not done after all/ }).click();
  await expect.poll(() => worker.marks.map(({ mark }) => mark)).toEqual(['done', 'undo']);
});

test('a timer waits for its button, and the Worker is asked to start it', async ({ page }) => {
  const worker = await open(page);
  await expect(page.getByText('Takes at least 5 min')).toBeVisible();
  await page.getByRole('button', { name: `Start the timer: ${COOL}` }).click();
  await expect
    .poll(() => worker.asked)
    .toContainEqual({
      action: `steps/${encodeURIComponent('example-soup/cool')}/start`,
      body: { start: true },
    });
});

test('a running timer stays put and counts down, then says what to do', async ({ page }) => {
  const worker = await open(page);
  await expect(page.getByText(/18 minutes left, until 12:24/)).toBeVisible();
  await expect(
    page.getByText('When the time is up: Take the example soup off the heat'),
  ).toBeVisible();
  await page.getByRole('button', { name: /^Give it 23 minutes from now/ }).click();
  await expect
    .poll(() => worker.asked.map(({ action }) => action))
    .toContain(`timers/${encodeURIComponent('example-soup/simmer')}`);
  await page.getByRole('button', { name: /^Not started after all/ }).click();
  await expect.poll(() => worker.asked.map(({ body }) => body)).toContainEqual({ start: false });
});

test('with no probe in the recipe, a kitchen that says nothing is not worth a warning', async ({
  page,
}) => {
  await open(page, soup({ degraded: true }));
  await expect(page.getByText('No readings from the kitchen')).toHaveCount(0);
});

test('a question about a step is asked on the step itself', async ({ page }) => {
  await open(page);
  await expect(page.getByPlaceholder(/how will I know/)).toHaveCount(0);
  await page.getByRole('button', { name: `Ask about this step: ${SERVE}` }).click();
  await expect(page.getByPlaceholder(/how will I know/)).toBeVisible();
  await expect(page).toHaveURL(/\/cook\//);
});
