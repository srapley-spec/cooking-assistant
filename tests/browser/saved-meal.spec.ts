/** The page of a meal that was cooked and kept: already saved, and deleted from here if wanted. */
import type { Debrief } from '@cooking-assistant/core';
import { expect, test } from '@playwright/test';
import { agreed, signedInWith } from './contract-worker.ts';
import { openRows } from './meal-rows.ts';
import { expectSoundScreen } from './screen.ts';

const COOK = 'example-1';
const DEBRIEF = `/debrief/?id=${COOK}`;

test('a cook that has ended is already saved, and the first thing offered is to leave', async ({
  page,
}) => {
  await signedInWith(page);
  await page.goto(DEBRIEF);
  await expect(page.getByText('Saved', { exact: false }).first()).toBeVisible();
  const done = page.getByRole('link', { name: 'Done', exact: true });
  await expect(done).toHaveAttribute('href', '/');
  // Nothing about making it public is in the way.
  await expect(page.getByRole('button', { name: 'Publish this cook' })).toBeHidden();
  const first = await done.boundingBox();
  const quick = await page.locator('summary').filter({ hasText: 'Quick things' }).boundingBox();
  expect(first?.y).toBeLessThan(quick?.y ?? 0);
});

test('a saved cook is deleted from its own page, and Home offers to put it back', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  await page.goto(DEBRIEF);
  await page.getByRole('button', { name: 'Delete this cook' }).click();
  await expect(page.getByText('Cook deleted.')).toBeVisible();
  expect(worker.sentTo('DELETE', `/cooks/${COOK}`)).toHaveLength(1);
  // Opening Home again does not offer it again.
  await expect.poll(() => new URL(page.url()).search).toBe('');

  await page.getByRole('button', { name: 'Undo that' }).click();
  await expect(page.getByText(/^Example lunch, /)).toBeVisible();
  expect(worker.sentTo('POST', `/cooks/${COOK}/restore`)).toHaveLength(1);
});

test('a cook with a public record, or one still going, is not offered for deleting here', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  const { cook, ...rest } = agreed<Debrief>('cooks-debrief');
  for (const change of [{ published: true }, { finished: false }]) {
    worker.answer('cooks-debrief', {
      status: 200,
      body: { ...rest, cook: { ...cook, ...change } },
    });
    await page.goto(DEBRIEF);
    await expect(page.getByText(/^Example lunch, /)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Delete this cook' })).toHaveCount(0);
  }
});

test('each part of a saved meal is one row that says what it holds, opened only when wanted', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  worker.answer('proposals-list', { status: 200, body: { v: 1, proposals: [] } });
  await page.goto(DEBRIEF);
  await expect(page.getByRole('link', { name: 'Done', exact: true })).toBeVisible();
  const row = (title: string) => page.locator('summary').filter({ hasText: title });
  await expect(row('Quick things')).toContainText('1 photo');
  await expect(row('What you said')).toContainText(/\d+ lines?/);
  await expect(row('Gaps in the record')).toContainText(/\d+ gaps?/);
  // Nothing is open, so nothing asks for anything.
  await expect(page.locator('details[open]')).toHaveCount(0);
  await expect(page.getByLabel('One line to remember')).toBeHidden();
  await expect(page.getByLabel(/^Type it/)).toBeHidden();
  await expectSoundScreen(page);

  await openRows(page, 'Quick things');
  await expect(page.getByLabel('One line to remember')).toBeVisible();
});

test('what an assistant proposed is waiting for an answer, so its row is already open', async ({
  page,
}) => {
  await signedInWith(page);
  await page.goto(DEBRIEF);
  const row = page.locator('details').filter({ hasText: 'From your conversation' });
  await expect(row).toHaveAttribute('open', '');
  // One of the three is waiting. One is answered and one is out of date.
  await expect(row.locator('summary')).toContainText('1 to decide');
  await expect(page.locator('details[open]')).toHaveCount(1);
});

test('while a cook is still going its page is open, with nothing folded but publishing', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  const debrief = agreed<Debrief>('cooks-debrief');
  const cook = { ...debrief.cook, finished: false };
  worker.answer('cooks-debrief', { status: 200, body: { ...debrief, cook } });
  await page.goto(DEBRIEF);
  await expect(page.getByRole('heading', { name: 'Quick things' })).toBeVisible();
  await expect(page.getByLabel('One line to remember')).toBeVisible();
  await expect(page.locator('details')).toHaveCount(1);
});

test('a proposal that is refused leaves its row open, with why in sight', async ({ page }) => {
  const worker = await signedInWith(page);
  worker.answer('proposals-accept', 'conflict');
  await page.goto(DEBRIEF);
  const row = page.locator('details').filter({ hasText: 'From your conversation' });
  await row.getByRole('button', { name: /^Accept/ }).click();
  // Nothing waits any more, and the row has not shut on what happened.
  await expect(page.getByText(/so nothing was changed\. Ask again\./)).toBeVisible();
  await expect(row.locator('summary')).not.toContainText('to decide');
  await expect(row).toHaveAttribute('open', '');
});

test('proposals that could not be fetched say so in the open, not inside a shut row', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  worker.answer('proposals-list', { status: 500, body: { v: 1, error: { code: 'failed' } } });
  await page.goto(DEBRIEF);
  await expect(page.getByRole('link', { name: 'Done', exact: true })).toBeVisible();
  const row = page.locator('details').filter({ hasText: 'From your conversation' });
  await expect(row).toHaveAttribute('open', '');
  await expect(row.getByRole('button', { name: /again/i })).toBeVisible();
});
