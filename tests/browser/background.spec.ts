/** Recipes made in the background: the person can leave, and finds what was made, or why not. */
import type { AssistantReply, Work } from '@cooking-assistant/core';
import { expect, test, type Page } from '@playwright/test';
import { agreed, signedInWith, type ContractWorker } from './contract-worker.ts';

const WORK = '/assistant/work/work-1';
/** The Worker's answer when it will do the job in the background. */
const LATER = { status: 202, body: agreed('assistant-later') };
const posts = (worker: ContractWorker) => worker.sentTo('POST', '/assistant').length;
const looks = (worker: ContractWorker) => worker.sentTo('GET', WORK).length;

/**
 * Holds a long job's request until the page has been seen to say stay, and not yet that the
 * person can leave. Set after the stand-in Worker's route, because the newest route is tried first.
 */
async function staysUntilKept(page: Page, job: string, leave: string): Promise<{ seen: number }> {
  const count = { seen: 0 };
  await page.route('**/api/v1/assistant', async (route) => {
    if ((route.request().postDataJSON() as { job: string }).job !== job) return route.fallback();
    await expect(page.getByText('Stay on this screen for a moment')).toBeVisible();
    await expect(page.getByText(leave)).toBeHidden();
    count.seen += 1;
    return route.fallback();
  });
  return count;
}

/** Ideas on the screen, and a Worker that will write the recipe in the background. */
async function ideasWith(page: Page): Promise<ContractWorker> {
  const worker = await signedInWith(page);
  const ideas = [{ name: 'Leek pie', about: 'Good on a cold day.', minutes: 40, uses: ['leeks'] }];
  const body = { ...agreed<AssistantReply>('assistant-ideas'), answer: 'One idea.', ideas };
  worker.answer('assistant-ideas', { status: 200, body });
  worker.answer('assistant-invent-with-how-much', LATER);
  worker.answer('assistant-work-read', 'working');
  const stayed = await staysUntilKept(page, 'invent', 'You do not have to wait here');
  await page.goto('/new-recipe/');
  await page.getByRole('textbox').fill('Leeks to use up.');
  await page.getByRole('button', { name: 'Suggest ideas', exact: true }).click();
  await page.getByRole('button', { name: 'Write this recipe: Leek pie' }).click();
  await page.getByRole('button', { name: 'Write it', exact: true }).click();
  await expect(page.getByText('You do not have to wait here')).toBeVisible();
  expect(stayed.seen).toBe(1);
  return worker;
}

test('a recipe being written says you can leave, and opens when it is done if you stay', async ({
  page,
}) => {
  const worker = await ideasWith(page);
  await expect(page.getByText('Keep this screen open')).toBeHidden();
  await expect.poll(() => looks(worker)).toBeGreaterThan(0);
  await expect(page).toHaveURL(/\/new-recipe\//);
  worker.answer('assistant-work-read', 'ok');
  await expect(page).toHaveURL(/\/drafts\/\?id=draft-1/);
  expect(posts(worker)).toBe(2);
});

test('coming back to Ideas waits for the same recipe and does not ask for it again', async ({
  page,
}) => {
  const worker = await ideasWith(page);
  await page.goto('/recipes/');
  await page.goto('/new-recipe/');
  await expect(page.getByText('Writing the recipe')).toBeVisible();
  await expect(page.getByRole('status').getByRole('heading', { name: 'Leek pie' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Write this recipe/ })).toBeDisabled();
  worker.answer('assistant-work-read', 'ok');
  await expect(page).toHaveURL(/\/drafts\/\?id=draft-1/);
  expect(posts(worker)).toBe(2);

  // Back on Ideas the recipe is not waited for a second time.
  await page.goto('/new-recipe/');
  await expect(page.getByRole('button', { name: 'Write this recipe: Leek pie' })).toBeVisible();
});

test('coming back to a recipe that could not be written says why, once', async ({ page }) => {
  const worker = await ideasWith(page);
  await page.goto('/recipes/');
  worker.answer('assistant-work-read', 'failed');
  const before = looks(worker);
  await page.goto('/new-recipe/');
  await expect(page.getByText('Writing the recipe')).toBeVisible();
  await expect.poll(() => looks(worker), { timeout: 15_000 }).toBeGreaterThan(before);
  await expect(page.getByText('The assistant is not available.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Write this recipe: Leek pie' })).toBeVisible();
});

test('a photo or link read in the background opens its draft when it is done', async ({ page }) => {
  const worker = await signedInWith(page);
  worker.answer('assistant-capture', LATER);
  worker.answer('assistant-work-read', 'working');
  const stayed = await staysUntilKept(page, 'capture', 'You can leave this screen');
  await page.goto('/add/');
  await page.getByRole('button', { name: 'Type it in' }).click();
  await page.getByRole('textbox').fill('Leek soup');
  await page.getByRole('button', { name: 'Make the recipe' }).click();
  await expect(page.getByText('You can leave this screen')).toBeVisible();
  expect(stayed.seen).toBe(1);
  await expect.poll(() => looks(worker)).toBeGreaterThan(0);
  worker.answer('assistant-work-read', 'ok');
  await expect(page).toHaveURL(/\/drafts\/\?id=draft-1/);
});

test('Waiting for you shows what is being made, shows it once made, and lets a failure go', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  const { work } = agreed<{ work: Work[] }>('assistant-work-list', 'some');
  worker.answer('assistant-work-list', 'some');
  worker.answer('drafts-list', { status: 200, body: { v: 1, drafts: [] } });
  await page.goto('/drafts/');
  const made = page.locator('section', { hasText: 'Being made now' });
  await expect(made.getByText('A vegetable traybake for four')).toBeVisible();
  await expect(made.getByText('Being written now')).toBeVisible();
  await expect(
    made.getByText('Reading this did not work. The assistant could not be'),
  ).toBeVisible();
  await expect(page.getByText('No drafts to check.')).toBeVisible();

  // The recipe is written: it leaves the list of work and is among the drafts without a reload.
  worker.answer('drafts-list', 'ok');
  worker.answer('assistant-work-list', { status: 200, body: { v: 1, work: work.slice(1) } });
  await expect(page.getByRole('link', { name: /Example new soup/ })).toBeVisible();
  await expect(made.getByText('Being written now')).toBeHidden();

  worker.answer('assistant-work-list', 'ok');
  await made.getByRole('button', { name: 'Dismiss' }).click();
  await expect(made).toBeHidden();
  expect(worker.sentTo('DELETE', '/assistant/work/work-2')).toHaveLength(1);
});

test('Home says when something is being made, and when something could not be', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  worker.answer('assistant-work-list', 'some');
  await page.goto('/');
  await expect(page.getByRole('link', { name: /Being made now\s*1/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Could not be made\s*1/ })).toBeVisible();
});

test('losing touch while a recipe is written is not a failure, and it is not asked for again', async ({
  page,
}) => {
  const worker = await ideasWith(page);
  // No answer at all, then the Worker restarting, as after a locked phone or a deploy.
  await page.route(`**/api/v1${WORK}`, (route) => route.abort());
  await page.waitForTimeout(5_000);
  await page.unroute(`**/api/v1${WORK}`);
  worker.answer('assistant-work-read', {
    status: 503,
    body: agreed('assistant-adjust', 'cap-reached'),
  });
  await page.waitForTimeout(5_000);
  await expect(page.getByText('Writing the recipe')).toBeVisible();
  await expect(page.getByText('No answer came back')).toBeHidden();
  worker.answer('assistant-work-read', 'ok');
  await expect(page).toHaveURL(/\/drafts\/\?id=draft-1/);
  expect(posts(worker)).toBe(2);
});
