import type { Debrief, Proposal, RecordPreview } from '@cooking-assistant/core';
import { expect, test } from '@playwright/test';
import { recipes } from '../fixtures/index.ts';
import { agreed, isJpeg, PHOTO, signedInWith } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const COOK = 'example-1';
const DEBRIEF = `/debrief/?id=${COOK}`;
const PREVIEW = `/cooks/${COOK}/record-preview`;
const PUBLISH = `/cooks/${COOK}/publish`;
const SOUP = { level: 'recipe', id: 'example-soup' };

test('what was said, photographed and missed is all on one page', async ({ page }) => {
  await signedInWith(page);
  await page.goto(DEBRIEF);
  await expect(page.getByText(/^Example lunch, /)).toBeVisible();
  await expect(page.getByText('The soup was just right.').first()).toBeVisible();
  await expect(
    page.getByText('Nobody confirmed when this was done.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove photo: The soup' })).toBeVisible();
  await expectSoundScreen(page);
});

test('a heart, a line and a photo are saved for the dish they are about', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto(DEBRIEF);
  await page.getByRole('combobox', { name: 'About' }).selectOption({ label: 'Example soup' });

  // "Who is this from?" has a button of the same name, and is there before the hearts are.
  const heart = page
    .getByRole('group', { name: /^Hearts/ })
    .getByRole('button', { name: 'Laura', exact: true });
  await heart.click();
  await expect(page.getByRole('button', { name: 'Laura loves it' })).toBeVisible();
  expect(worker.sentTo('POST', '/hearts')).toEqual([{ by: 'laura', target: SOUP, on: true }]);

  const line = page.getByLabel('One line to remember');
  await line.fill('More pepper.');
  // A shared device does not know who is speaking until somebody says.
  await expect(page.getByRole('button', { name: 'Save the line' })).toBeDisabled();
  await page.getByRole('group', { name: 'Who is this from?' }).getByText('Sam').click();
  await page.getByRole('button', { name: 'Change it' }).click();
  await page.getByRole('button', { name: 'Save the line' }).click();
  await expect(line).toHaveValue('');
  await expect
    .poll(() => worker.sentTo('POST', `/cooks/${COOK}/feedback`))
    .toEqual([{ by: 'sam', target: SOUP, text: 'More pepper.', verdict: 'change' }]);

  await page.getByLabel('Add a photo of the food').setInputFiles(PHOTO);
  await expect.poll(() => worker.sentTo('POST', '/photos')).toHaveLength(1);
  const [photo] = worker.sentTo('POST', '/photos') as [
    { image: { type: string; data: string }; target: object; cook: string },
  ];
  expect(isJpeg(photo.image)).toBe(true);
  expect(photo).toMatchObject({ target: SOUP, cook: COOK });
});

test('a dish made for the first time can be marked as cooked here, and undone', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  const soup = { ...recipes['example-soup'], untested: true };
  const stored = { ...agreed<object>('library-read'), recipes: { 'example-soup': soup } };
  worker.answer('library-read', { status: 200, body: stored });
  await page.goto(DEBRIEF);
  await expect(page.getByRole('heading', { name: 'Made for the first time?' })).toBeVisible();
  await page.getByRole('button', { name: 'We’ve cooked it' }).click();
  await expect(page.getByText('Marked as cooked just now.')).toBeVisible();
  expect(worker.sentTo('POST', '/recipes/example-soup/cooked')).toHaveLength(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'We’ve cooked it' })).toBeVisible();
  await expectSoundScreen(page);
});

test('nothing is asked about dishes cooked before', async ({ page }) => {
  await signedInWith(page);
  await page.goto(DEBRIEF);
  await expect(page.getByText(/^Example lunch, /)).toBeVisible();
  await expect(page.getByRole('button', { name: 'We’ve cooked it' })).toHaveCount(0);
});

test('talking it over brings back what it heard and what it would change', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto(DEBRIEF);
  await page.getByLabel(/^Type it/).fill('The soup was just right. The skin was pale.');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(
    page.getByText('1 thing you said and 1 change to check on this screen.'),
  ).toBeVisible();
  expect(worker.sentTo('POST', '/assistant')).toEqual([
    {
      job: 'debrief',
      text: 'The soup was just right. The skin was pale.',
      context: { cook: COOK },
    },
  ]);
  expect(worker.queries('/proposals').at(-1)).toBe(`?cook=${COOK}`);
});

test('what somebody is reported to have said names them before it is accepted', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  const { proposals } = agreed<{ proposals: Proposal[] }>('proposals-list');
  const heard = proposals
    .filter(({ kind }) => kind === 'feedback')
    .map((one) => ({ ...one, by: 'laura', status: 'waiting', example: false }));
  worker.answer('proposals-list', { status: 200, body: { v: 1, proposals: heard } });
  await page.goto(DEBRIEF);
  const card = page.getByRole('listitem').filter({ hasText: 'Keep: the soup' });
  await expect(card).toContainText('Laura said:');
  await expect(card.getByRole('button', { name: 'Accept: Keep: the soup' })).toBeEnabled();
});

test('each field a change would alter is on its own line', async ({ page }) => {
  const worker = await signedInWith(page);
  const [first] = agreed<{ proposals: Proposal[] }>('proposals-list').proposals;
  const before = 'Chop. (5 minutes)\nequipment: board';
  const after = 'Chop. (5 minutes)\nequipment: grater';
  const proposals = [{ ...first, before, after }];
  worker.answer('proposals-list', { status: 200, body: { v: 1, proposals } });
  await page.goto(DEBRIEF);
  // What is drawn, because the text itself has its line breaks either way.
  const drawn = (words: string) => page.getByText(words).innerText();
  expect((await drawn('equipment: board')).split('\n')).toContain('equipment: board');
  expect((await drawn('equipment: grater')).split('\n')).toContain('equipment: grater');
});

test('a gap is answered with a note, and never filled in', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto(DEBRIEF);
  await page.getByLabel('What you remember').fill('About half past twelve');
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await page.getByRole('group', { name: 'Who is this from?' }).getByText('Laura').click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved as a note: About half past twelve')).toBeVisible();
  expect(worker.sentTo('POST', `/cooks/${COOK}/notes`)).toEqual([
    {
      by: 'laura',
      text: 'Example soup: Nobody confirmed when this was done. About half past twelve',
    },
  ]);
});

test('a line that could not be saved is still in the box', async ({ page }) => {
  const worker = await signedInWith(page);
  worker.answer('cooks-feedback', 'not-found');
  await page.goto(DEBRIEF);
  await page.getByRole('group', { name: 'Who is this from?' }).getByText('Sam').click();
  const line = page.getByLabel('One line to remember');
  await line.fill('More pepper.');
  await page.getByRole('button', { name: 'Save the line' }).click();
  await expect(page.getByText('This is not here any more.')).toBeVisible();
  await expect(line).toHaveValue('More pepper.');
});

test('accepting a proposal shows what it saved, and a failed refresh loses nothing', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  await page.goto(DEBRIEF);
  await page.getByLabel(/^Type it/).fill('Half a thought');
  const debrief = agreed<Debrief>('cooks-debrief');
  const [said] = debrief.feedback;
  if (!said) throw new Error('The example has no feedback');
  const heard = { ...said, id: 'feedback-2', target: null, text: 'Everyone had seconds.' };
  worker.answer('cooks-debrief', { status: 200, body: { ...debrief, feedback: [said, heard] } });
  await page.getByRole('button', { name: /^Accept/ }).click();
  await expect(page.getByText('Everyone had seconds.')).toBeVisible();

  worker.answer('cooks-debrief', 'not-found');
  await page.getByRole('button', { name: 'Remove photo: The soup' }).click();
  await expect(page.getByText('The app has no record of this meal')).toBeVisible();
  await expect(page.getByLabel(/^Type it/)).toHaveValue('Half a thought');
});

test('publishing sends exactly what was shown, and nothing that was not switched on', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  await page.goto(DEBRIEF);
  await expect(page.getByRole('button', { name: 'Publish this cook' })).toBeEnabled();
  expect(worker.queries(PREVIEW)).toEqual(['?notes=false&feedback=false']);

  await page.getByRole('switch', { name: 'Photo: The soup' }).click();
  await expect.poll(() => worker.queries(PREVIEW).at(-1)).toContain('photos=photo-1');
  await expect(page.getByText('"Five minutes less."')).toBeVisible();
  await expectSoundScreen(page);

  const { cook, ...rest } = agreed<Debrief>('cooks-debrief');
  worker.answer('cooks-debrief', {
    status: 200,
    body: { ...rest, cook: { ...cook, published: true } },
  });
  await page.getByRole('button', { name: 'Publish this cook' }).click();
  expect(worker.sentTo('POST', PUBLISH)).toEqual([]);
  await page.getByRole('button', { name: 'Publish it' }).click();
  await expect(page.getByText('This cook has been published.')).toBeVisible();
  const { fingerprint } = agreed<RecordPreview>('cooks-record-preview');
  expect(worker.sentTo('POST', PUBLISH)).toEqual([
    { notes: false, feedback: false, photos: ['photo-1'], fingerprint },
  ]);
});

test('nothing can be published until the record for these choices is on the screen', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  await page.goto(DEBRIEF);
  const publish = page.getByRole('button', { name: 'Publish this cook' });
  await expect(publish).toBeEnabled();
  worker.answer('cooks-record-preview', {
    status: 422,
    body: {
      v: 1,
      error: {
        code: 'invalid',
        message: 'This cannot be published as it is.',
        details: [{ path: 'feedback/0/text', message: 'It names a person.' }],
      },
    },
  });
  await page.getByRole('switch', { name: 'What people said' }).click();
  await expect(page.getByText('It names a person.')).toBeVisible();
  await expect(publish).toBeDisabled();
});

test('a record that changed since it was looked at is shown again before anything is public', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  const changed = 'This has changed since you looked at it. Look again first.';
  worker.answer('cooks-publish', {
    status: 409,
    body: { v: 1, error: { code: 'conflict', message: changed } },
  });
  await page.goto(DEBRIEF);
  await page.getByRole('button', { name: 'Publish this cook' }).click();
  const newer = { ...agreed<RecordPreview>('cooks-record-preview'), fingerprint: 'newer' };
  worker.answer('cooks-record-preview', { status: 200, body: newer });
  await page.getByRole('button', { name: 'Publish it' }).click();
  await expect(page.getByText(changed)).toBeVisible();
  await expect(page.getByText('This cook has been published.')).toHaveCount(0);

  // The first yes was for the older record, so it is asked again, for the newer one.
  await expect(page.getByRole('button', { name: 'Publish it' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Publish this cook' }).click();
  await page.getByRole('button', { name: 'Publish it' }).click();
  await expect.poll(() => worker.sentTo('POST', PUBLISH)).toHaveLength(2);
  expect(worker.sentTo('POST', PUBLISH).at(-1)).toMatchObject({ fingerprint: 'newer' });
});

test('what is saved while the page is open is in the record before it is published', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  await page.goto(DEBRIEF);
  const photo = page.getByRole('switch', { name: 'Photo: The soup' });
  await photo.click();
  await expect.poll(() => worker.queries(PREVIEW)).toHaveLength(2);

  worker.answer('cooks-debrief', {
    status: 200,
    body: { ...agreed<Debrief>('cooks-debrief'), photos: [] },
  });
  await page.getByRole('button', { name: 'Remove photo: The soup' }).click();
  await expect(photo).toHaveCount(0);
  await expect.poll(() => worker.queries(PREVIEW).at(-1)).toBe('?notes=false&feedback=false');
});

test('a cook that has not ended cannot be published', async ({ page }) => {
  const worker = await signedInWith(page);
  const { cook, ...rest } = agreed<Debrief>('cooks-debrief');
  worker.answer('cooks-debrief', {
    status: 200,
    body: { ...rest, cook: { ...cook, finished: false } },
  });
  await page.goto(DEBRIEF);
  await expect(page.getByText('This cook has not ended yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish this cook' })).toHaveCount(0);
});

test('a meal written up afterwards opens with what is missing, and is public already', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  const debrief = agreed<Debrief>('cooks-debrief');
  const { cook } = debrief;
  worker.answer('cooks-debrief', {
    status: 200,
    body: { ...debrief, cook: { ...cook, finished: true, published: true } },
  });
  const place = { v: 1, plan: null, menu: 'example-lunch', name: 'Example lunch', date: cook.date };
  worker.answer('cooks-meal-dated', {
    status: 200,
    body: { ...place, cook: { id: COOK, state: 'finished' } },
  });
  await page.goto(DEBRIEF);
  await expect(page.getByText(/You are on After, which is as far as this meal/)).toBeVisible();
  await expect(page.getByText('This cook has been published.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish this cook' })).toHaveCount(0);
});

test('a meal with no record at all says so', async ({ page }) => {
  const worker = await signedInWith(page);
  worker.answer('cooks-debrief', 'not-found');
  await page.goto(DEBRIEF);
  await expect(page.getByText('The app has no record of this meal')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});
