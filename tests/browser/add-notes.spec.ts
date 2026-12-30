/** A person's own notes, given while adding a recipe for the assistant to work in. */
import type { Draft } from '@cooking-assistant/core';
import { expect, test } from '@playwright/test';
import { inventFrame } from './app-frame.ts';
import { agreed, PHOTO, signedInWith } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const DRAFT = '/drafts/?id=draft-1';
const PHOTOS = 'Take or choose photos';
const MAKE = 'Make the recipe';
const realDraft = (): Draft => ({ ...agreed<Draft>('drafts-read'), example: false });

test('notes can be added whichever way the recipe comes, and are sent to be worked in', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  const NOTES = 'Add your own notes';
  const box = page.getByLabel(/^Your notes/);
  const sent = () => worker.sentTo('POST', '/assistant') as { context: { notes?: string } }[];
  const starts = [
    () => page.getByLabel(PHOTOS).setInputFiles(PHOTO),
    async () => {
      await page.getByRole('button', { name: 'Paste a link' }).click();
      await page.getByLabel('Link to the recipe').fill('https://example.test/soup');
    },
    async () => {
      await page.getByRole('button', { name: 'Type it in' }).click();
      await page.getByRole('textbox').fill('Leek soup.');
    },
  ];
  for (const [index, start] of starts.entries()) {
    await page.goto('/add/');
    await start();
    // Nothing more is asked of anyone who wants the recipe as it stands.
    await expect(box).toHaveCount(0);
    await page.getByRole('button', { name: NOTES }).click();
    await expect(box).toBeFocused();
    await box.fill(' We halve the sugar. ');
    await expectSoundScreen(page);
    await page.getByRole('button', { name: MAKE }).click();
    await expect(page).toHaveURL(DRAFT);
    expect(sent()[index]?.context.notes).toBe('We halve the sugar.');
  }

  // Notes are for one recipe: starting another way leaves none behind.
  await page.goto('/add/');
  await page.getByRole('button', { name: 'Type it in' }).click();
  await page.getByRole('button', { name: NOTES }).click();
  await box.fill('Less salt.');
  await page.getByRole('button', { name: 'Add it another way' }).click();
  await page.getByRole('button', { name: 'Type it in' }).click();
  await page.getByRole('textbox').fill('Leek soup.');
  await page.getByRole('button', { name: MAKE }).click();
  await expect(page).toHaveURL(DRAFT);
  expect(sent()[3]?.context).not.toHaveProperty('notes');
});

test('notes are kept when the only photo is taken away for a better one', async ({ page }) => {
  await signedInWith(page);
  await page.goto('/add/');
  await page.getByLabel(PHOTOS).setInputFiles(PHOTO);
  await page.getByRole('button', { name: 'Add your own notes' }).click();
  await page.getByLabel(/^Your notes/).fill('Less salt.');
  await page.getByRole('button', { name: 'Remove photo 1' }).click();
  await page.getByLabel(PHOTOS).setInputFiles(PHOTO);
  await expect(page.getByLabel(/^Your notes/)).toHaveValue('Less salt.');
});

test('notes left behind do not go with a recipe shared from another app', async ({ page }) => {
  const shared = { text: 'https://example.test/pie', photo: null, left: 0 };
  const answers: Record<string, unknown> = { 'share.take': { text: null, photo: null, left: 0 } };
  await inventFrame(page, answers);
  const worker = await signedInWith(page);
  await page.goto('/add/');
  await page.getByLabel(PHOTOS).setInputFiles(PHOTO);
  await page.getByRole('button', { name: 'Add your own notes' }).click();
  await page.getByLabel(/^Your notes/).fill('Less salt.');
  await page.getByRole('button', { name: 'Remove photo 1' }).click();
  answers['share.take'] = shared;
  await page.evaluate(`window.__bridge.receive({ v: 1, event: 'share.received', data: {} })`);
  await expect(page.getByLabel('Link to the recipe')).toHaveValue(shared.text);
  await expect(page.getByLabel(/^Your notes/)).toHaveCount(0);
  await page.getByRole('button', { name: MAKE }).click();
  await expect(page).toHaveURL(DRAFT);
  const [sent] = worker.sentTo('POST', '/assistant') as [{ context: object }];
  expect(sent.context).toEqual({ link: shared.text });
});

test('a draft shows the notes it was made with', async ({ page }) => {
  const worker = await signedInWith(page);
  const draft = realDraft();
  const source = { ...draft.source, notes: 'We halve the sugar.' };
  worker.answer('drafts-read', { status: 200, body: { ...draft, source } });
  await page.goto(DRAFT);
  await expect(page.getByText('Your notes')).toBeVisible();
  await expect(page.getByText('We halve the sugar.')).toBeVisible();
  await expectSoundScreen(page);
});
