import type { AssistantReply } from '@cooking-assistant/core';
import { expect, test, type Page } from '@playwright/test';
import { agreed, OTHER_PHOTO, PHOTO } from './contract-worker.ts';
import { FROZEN, inventFreezer } from './invented-freezer.ts';
import { expectSoundScreen } from './screen.ts';

test.skip(({ viewport }) => viewport?.height === 640, 'The kitchen wall shows only the cook.');

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

test('what to use first is first, and is still called safe', async ({ page }) => {
  await inventFreezer(page);
  await page.goto('/freezer/');
  const headings = page.getByRole('main').getByRole('heading', { level: 2 });
  await expect(headings.first()).toHaveText('Past its best, still safe · 1');
  await expect(page.getByText('4 things · 2 places')).toBeVisible();
  await expectSoundScreen(page);
  await button(page, 'By place').click();
  await expect(page.getByRole('heading', { name: 'Bottom drawer · 1' })).toBeVisible();
  await page.getByLabel('Search the freezer').fill('zzz');
  await expect(page.getByText('Nothing here matches “zzz”.')).toBeVisible();
});

test('using some and using it all are each one step to undo', async ({ page }) => {
  const freezer = await inventFreezer(page);
  await page.goto('/freezer/');
  await button(page, /^Example thighs/).click();
  await expect(page.getByText('it is still safe to eat')).toBeVisible();
  await button(page, 'Used some').click();
  await button(page, 'One fewer thighs').click();
  await expectSoundScreen(page);
  await button(page, 'Save: 6 left').click();
  await expect(page.getByText('8 thighs changed to 6 thighs.')).toBeVisible();
  await button(page, 'Undo that').click();
  await expect(button(page, /^Example thighs/)).toContainText('8 thighs');

  await button(page, 'Used it all').click();
  await expect(page.getByText('Example thighs used up')).toBeVisible();
  await expect(button(page, /^Example thighs/)).toHaveCount(0);
  expect(freezer.gone).toEqual({ thighs: 'used' });
  await button(page, 'Undo that').click();
  await expect(button(page, /^Example thighs/)).toBeVisible();
  expect(freezer.gone).toEqual({ thighs: null });
});

test('something can be moved, and put right', async ({ page }) => {
  const freezer = await inventFreezer(page);
  await page.goto('/freezer/');
  await button(page, /^Something red/).click();
  await button(page, 'Move').click();
  await page.getByLabel('Somewhere else').fill('Garage');
  await button(page, 'Move it there').click();
  await expect(button(page, /^Something red/)).toContainText('Garage');
  await button(page, 'Change').click();
  await page.getByLabel('What it is').fill('Example sauce');
  await page.getByLabel('Day it was frozen').fill('2031-01-06');
  await button(page, 'Save').click();
  await expect(page.getByText('a day still to come')).toBeVisible();
  await page.getByLabel('Day it was frozen').fill('2031-01-04');
  await page.getByLabel(/^Kind of food/).selectOption('Cooked meal');
  await expectSoundScreen(page);
  await button(page, 'Save').click();
  await expect(button(page, /^Example sauce/)).toContainText('Best by 4 May');
  expect(freezer.things.find(({ id }) => id === 'red')).toMatchObject({
    ...{ name: 'Example sauce', place: 'Garage', kind: 'cooked-meal', unsure: false },
    ...{ amount: { quantity: 1, unit: 'tub' }, frozen: { from: '2031-01-04', to: '2031-01-04' } },
  });
});

test('the household’s own recipes that use something are offered', async ({ page }) => {
  const { worker } = await inventFreezer(page);
  // Nothing saved since the site was built.
  const body = { v: 1, recipes: {}, menus: {} };
  worker.answer('library-read', { status: 200, body });
  await page.goto('/freezer/?id=leeks');
  const soup = page.getByRole('main').getByRole('link', { name: /soup/i });
  await expect(soup.first()).toHaveAttribute('href', /^\/recipes\//);
});

test('when someone else changed it first, theirs is shown', async ({ page }) => {
  const freezer = await inventFreezer(page);
  await page.goto('/freezer/?id=thighs');
  await expect(button(page, 'Used it all')).toBeVisible();
  freezer.conflict = true;
  freezer.things = FROZEN.map((one) => (one.id === 'thighs' ? { ...one, place: 'Garage' } : one));
  await button(page, 'Used it all').click();
  await expect(page.getByText(/Someone else changed this first/)).toBeVisible();
  await expect(button(page, /^Example thighs/)).toContainText('Garage');
});

test('a drawer is said, checked and then saved in one go', async ({ page }) => {
  const freezer = await inventFreezer(page, []);
  const reply = agreed<AssistantReply>('assistant-list-freezer');
  freezer.worker.answer('assistant-list-freezer', {
    status: 200,
    body: { ...reply, example: false },
  });
  await page.goto('/freezer/');
  await expectSoundScreen(page);
  await page.getByRole('link', { name: 'List the first drawer' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Which part are you doing?');
  await expectSoundScreen(page);
  await button(page, 'Top drawer').click();
  await expect(button(page, 'Make the list')).toBeDisabled();
  await page.getByLabel('Say it or type it').fill('A big bag of peas, and mince from October');
  await expectSoundScreen(page);
  await button(page, 'Make the list').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Top drawer: check the list');
  await expect(button(page, /^Example mince/)).toContainText('Frozen in October 2030');
  expect(freezer.things).toEqual([]);
  await expectSoundScreen(page);

  await button(page, 'That is right').click();
  await expect(button(page, 'That is right')).toHaveCount(0);
  await button(page, /^Example mince/).click();
  await page.getByLabel(/^How much/).fill('500 g');
  await button(page, 'Save').first().click();
  await button(page, 'A few months ago').click();
  await button(page, 'Save 2 things to Top drawer').click();
  await expect(page.getByText('✓ Top drawer: 2 things')).toBeVisible();
  await expectSoundScreen(page);
  expect(freezer.things).toMatchObject([
    { name: 'Example peas', place: 'Top drawer', unsure: false, frozen: { from: '2030-07-05' } },
    { name: 'Example mince', amount: { quantity: 500, unit: 'g' }, frozen: { to: '2030-10-31' } },
  ]);
  await button(page, 'Next drawer').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Which part are you doing?');
});

test('a made-up reply is never saved', async ({ page }) => {
  await inventFreezer(page, []);
  await page.goto('/freezer/add/');
  await button(page, 'Shelf').click();
  await page.getByLabel('Say it or type it').fill('peas');
  await button(page, 'Make the list').click();
  await expect(page.getByText('This is an example reply, so it cannot be saved.')).toBeVisible();
  await expect(button(page, /^Save \d/)).toHaveCount(0);
});

test('photos of one drawer are sent together with the words', async ({ page }) => {
  const { worker } = await inventFreezer(page, []);
  await page.goto('/freezer/add/');
  await button(page, 'Door').click();
  await page.getByLabel('Take a photo').setInputFiles([PHOTO, OTHER_PHOTO]);
  await expect(page.getByRole('img', { name: /^Photo/ })).toHaveCount(2);
  await expectSoundScreen(page);
  await button(page, 'Make the list').click();
  await expect.poll(() => worker.sentTo('POST', '/assistant').length).toBe(1);
  expect(worker.sentTo('POST', '/assistant')[0]).toMatchObject({
    job: 'list-freezer',
    images: [{ type: 'image/jpeg' }, { type: 'image/jpeg' }],
  });
});

test('without the assistant, things are added one at a time', async ({ page }) => {
  const freezer = await inventFreezer(page, []);
  await page.goto('/freezer/add/');
  await page.getByLabel('Or what you call it at home').fill('Garage');
  await button(page, 'Use this name').click();
  await button(page, 'Add one thing at a time').click();
  await expect(button(page, /^Save 0/)).toBeDisabled();
  await button(page, 'Add to the list').click();
  await expect(page.getByText('Say what it is.')).toBeVisible();
  await page.getByLabel('What it is').fill('Example loaf');
  await page.getByLabel(/^How much/).fill('½ loaf');
  await button(page, 'Add to the list').click();
  await expect(page.getByLabel('What it is')).toHaveValue('');
  await expectSoundScreen(page);
  await button(page, 'Save 1 thing to Garage').click();
  await expect(page.getByText('✓ Garage: 1 thing')).toBeVisible();
  expect(freezer.worker.sentTo('POST', '/assistant')).toEqual([]);
  expect(freezer.things).toMatchObject([{ name: 'Example loaf', place: 'Garage', frozen: null }]);
});

test('an answer that comes after leaving a drawer is dropped', async ({ page }) => {
  const { worker } = await inventFreezer(page, []);
  const { promise: held, resolve: answer } = Promise.withResolvers<undefined>();
  await page.route('**/api/v1/assistant', async (route) => {
    if (worker.sentTo('POST', '/assistant').length > 0) await held;
    await worker.handle(route);
  });
  await page.goto('/freezer/add/');
  await button(page, 'Shelf').click();
  await page.getByLabel('Say it or type it').fill('peas');
  await button(page, 'Make the list').click();
  await page.getByLabel(/^Missed something/).fill('mince');
  await button(page, 'Add to the list').click();
  await button(page, 'Back: start this place again').click();
  await button(page, 'Back: a different place').click();
  await button(page, 'Door').click();
  const answered = page.waitForResponse('**/api/v1/assistant');
  answer(undefined);
  await answered;
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Door: what is in it?');
  await expect(button(page, 'Make the list')).toBeVisible();
  await button(page, 'Add one thing at a time').click();
  await expect(page.getByText('Nothing on the list yet.')).toBeVisible();
});

test('something removed after a save whose answer was lost is not kept', async ({ page }) => {
  const freezer = await inventFreezer(page, []);
  await page.goto('/freezer/add/');
  await button(page, 'Shelf').click();
  await button(page, 'Add one thing at a time').click();
  for (const name of ['Example loaf', 'Example mince']) {
    await page.getByLabel('What it is').fill(name);
    await button(page, 'Add to the list').click();
  }
  freezer.loseAnswer = true;
  await button(page, 'Save 2 things to Shelf').click();
  await expect(page.getByText(/Can’t reach the app/)).toBeVisible();
  expect(freezer.things).toHaveLength(2);
  await button(page, /^Example mince/).click();
  await button(page, 'Remove Example mince').click();
  await button(page, 'Save 1 thing to Shelf').click();
  await expect(page.getByText('✓ Shelf: 1 thing')).toBeVisible();
  const gone = freezer.things.filter(({ id }) => freezer.gone[id]);
  expect(gone.map(({ name }) => name)).toEqual(['Example mince']);
});

test('an undo that somebody else has overtaken is not offered again', async ({ page }) => {
  const freezer = await inventFreezer(page);
  await page.goto('/freezer/?id=thighs');
  await button(page, 'Used some').click();
  await button(page, 'Save: 7 left').click();
  await expect(button(page, 'Undo that')).toBeVisible();
  freezer.conflict = true;
  await button(page, 'Undo that').click();
  await expect(page.getByText(/Someone else changed this first/)).toBeVisible();
  await expect(button(page, 'Undo that')).toHaveCount(0);
});

test('something kept for a meal says which, and what taking it off the list does', async ({
  page,
}) => {
  const keptFor = [
    { plan: 'lunch', name: 'Example lunch', date: '2031-01-08', quantity: 4, unit: null },
  ];
  const freezer = await inventFreezer(
    page,
    FROZEN.map((one) => (one.id === 'thighs' ? { ...one, keptFor } : one)),
  );
  await page.goto('/freezer/');
  await expect(button(page, /^Example thighs/)).toContainText('Kept for a meal on Wednesday');
  await button(page, /^Example thighs/).click();
  await expect(page.getByRole('link', { name: 'Example lunch, Wednesday' })).toContainText(
    'Keeping 4',
  );
  await expectSoundScreen(page);
  await button(page, 'Used some').click();
  await button(page, 'One fewer thighs').click();
  await button(page, /^Save/).click();
  await expect(button(page, /^Example thighs/)).toContainText('Kept for a meal on Wednesday');
  expect(freezer.things.find(({ id }) => id === 'thighs')).not.toHaveProperty('keptFor');
  await button(page, 'Threw it away').click();
  await expect(page.getByText('It is back on the shopping list for Example lunch.')).toBeVisible();
});

test('ideas for something frozen start with it in the box, and nothing is sent', async ({
  page,
}) => {
  const { worker } = await inventFreezer(page);
  await page.goto('/freezer/');
  await button(page, /^Leeks/).click();
  await page.getByRole('link', { name: 'Get ideas', exact: true }).click();
  await expect(page).toHaveURL('/new-recipe/?freezer=leeks');
  await expect(page.getByRole('textbox')).toHaveValue('Leeks to use up from the freezer, 500g.');
  await expect(button(page, 'Suggest ideas')).toBeEnabled();
  expect(worker.sentTo('POST', '/assistant')).toEqual([]);
  await expectSoundScreen(page);
});
