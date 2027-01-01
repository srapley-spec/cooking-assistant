/** The page of a meal that was cooked and kept: already saved, and deleted from here if wanted. */
import type { Debrief } from '@cooking-assistant/core';
import { expect, test } from '@playwright/test';
import { agreed, signedInWith } from './contract-worker.ts';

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
  const quick = await page.getByRole('heading', { name: 'Quick things' }).boundingBox();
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
