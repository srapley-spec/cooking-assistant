import type { Draft, DraftContent } from '@cooking-assistant/core';
import { expect, test } from '@playwright/test';
import { agreed, isJpeg, OTHER_PHOTO, PHOTO, signedInWith } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const DRAFT = '/drafts/?id=draft-1';
const CONFIRM = '/drafts/draft-1/confirm';

/** The agreed draft is marked as made up, which cannot be saved. This is the same one, as if real. */
function realDraft(): Draft {
  return { ...agreed<Draft>('drafts-read'), example: false };
}
const EDIT = 'Edit the recipe';
const SAVE = 'I’ve checked it: save the recipe';

const PHOTOS = 'Take or choose photos';
const MAKE = 'Make the recipe';

test('a photo and a link are the two main ways to add a recipe', async ({ page }) => {
  await signedInWith(page);
  await page.goto('/add/');
  const photo = await page.locator('label', { hasText: PHOTOS }).boundingBox();
  const link = await page.getByRole('button', { name: 'Paste a link' }).boundingBox();
  const words = await page.getByRole('button', { name: 'Type it in' }).boundingBox();
  expect(link).toMatchObject({ width: photo?.width, height: photo?.height });
  expect(words?.height).toBeLessThan(link?.height ?? 0);
  const ideas = page.getByRole('main').getByRole('link', { name: 'Get ideas for what to cook' });
  expect((await ideas.boundingBox())?.y).toBeGreaterThan(link?.y ?? 0);
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expectSoundScreen(page);
});

test('a pasted link becomes a draft to check, and nothing is saved', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto('/add/');
  await page.getByRole('button', { name: 'Paste a link' }).click();
  await expect(page.getByLabel('Link to the recipe')).toBeFocused();
  await expect(page.getByRole('button', { name: MAKE })).toBeDisabled();
  await page.getByRole('textbox').fill('example.test');
  await expect(page.getByText('That is not a whole link yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: MAKE })).toBeDisabled();
  await page.getByRole('textbox').fill('This one: https://example.test/soup.');
  await expectSoundScreen(page);
  await page.getByRole('button', { name: MAKE }).click();
  // The draft opens by itself, as the recipe it will be.
  await expect(page).toHaveURL(DRAFT);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Check the draft');
  expect(worker.sentTo('POST', '/assistant')).toEqual([
    {
      job: 'capture',
      text: 'This one: https://example.test/soup.',
      context: { link: 'https://example.test/soup' },
    },
  ]);
  await expect(page.getByText('Check it against')).toBeVisible();
  await expectSoundScreen(page);
  expect(worker.sentTo('POST', CONFIRM)).toEqual([]);
});

test('a photo can be sent with no words, as a JPEG', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto('/add/');
  await page.getByLabel(PHOTOS).setInputFiles(PHOTO);
  await page.getByRole('button', { name: MAKE }).click();
  await expect(page).toHaveURL(DRAFT);
  const [request] = worker.sentTo('POST', '/assistant') as [
    { images: { type: string; data: string }[] },
  ];
  expect(request.images.map(isJpeg)).toEqual([true]);
});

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

test('several photos are sent as one recipe, in the order they were added', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto('/add/');
  await page.getByLabel(PHOTOS).setInputFiles([PHOTO, PHOTO]);
  await expect(page.getByRole('img', { name: /^Photo/ })).toHaveCount(2);
  await page.getByLabel('Add another page').setInputFiles(OTHER_PHOTO);
  await expect(page.getByRole('img', { name: 'Photo 3' })).toBeVisible();
  await expectSoundScreen(page);
  const last = await page.getByRole('img', { name: 'Photo 3' }).getAttribute('src');
  await page.getByRole('button', { name: 'Remove photo 1' }).click();
  await expect(page.getByRole('img', { name: /^Photo/ })).toHaveCount(2);
  expect(worker.sentTo('POST', '/assistant')).toEqual([]);

  await page.getByRole('button', { name: MAKE }).click();
  await expect(page).toHaveURL(DRAFT);
  const requests = worker.sentTo('POST', '/assistant') as [
    { images: { type: string; data: string }[] },
  ];
  expect(requests).toHaveLength(1);
  const [{ images }] = requests;
  expect(images.map(isJpeg)).toEqual([true, true]);
  expect(last).toContain(images[1]?.data);
  expect(images[0]?.data).not.toBe(images[1]?.data);

  await page.goBack();
  await expect(page.getByLabel(PHOTOS)).toBeEnabled();
  await expect(page.getByRole('img', { name: /^Photo/ })).toHaveCount(0);
});

test('when the allowance is spent it says so, and the words are kept', async ({ page }) => {
  const worker = await signedInWith(page);
  worker.answer('assistant-capture', {
    status: 429,
    body: agreed('assistant-adjust', 'cap-reached'),
  });
  await page.goto('/add/');
  await page.getByRole('button', { name: 'Type it in' }).click();
  await page.getByRole('textbox').fill('Leek soup');
  await page.getByRole('button', { name: MAKE }).click();
  await expect(page.getByText('used this month’s allowance')).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveValue('Leek soup');
  await expect(page.getByRole('button', { name: MAKE })).toBeEnabled();
});

test('drafts and proposed changes wait in one place', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto('/drafts/');
  const draft = page.getByRole('link', { name: 'Example new soup' });
  await expect(draft).toContainText('1 thing to look at');
  await expect(page.getByText('1 change to review')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Accept/ })).toHaveCount(1);
  expect(worker.queries('/proposals')).toEqual(['']);
  await expectSoundScreen(page);
  await draft.click();
  await expect(page).toHaveURL(DRAFT);
});

test('a draft shows what to check, and is saved as corrected', async ({ page }) => {
  const worker = await signedInWith(page);
  worker.answer('drafts-read', { status: 200, body: realDraft() });
  await page.goto(DRAFT);
  // It opens as the recipe it will be: its name, what to check, the card, then one Save.
  await expect(page.getByText('1 thing to check, marked below.')).toBeVisible();
  const toCheck = page.getByRole('listitem').filter({ hasText: 'The page did not say how long.' });
  await expect(toCheck).toContainText('Simmer the leeks in the stock.');
  await expect(page.getByRole('heading', { name: 'Example new soup' })).toBeVisible();
  await expect(page.getByText('Filed under: Lunch')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Change/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: SAVE })).toBeEnabled();
  await expectSoundScreen(page);

  await page.getByRole('button', { name: EDIT }).click();
  await expect(page.getByText('Check: The page did not say how long.')).toBeVisible();
  // It reads in the order of the finished card: the recipe, then where it is filed, then saving.
  const top = async (name: string | RegExp, role: 'button' | 'heading' = 'button') =>
    (await page.getByRole(role, { name }).first().boundingBox())?.y ?? 0;
  const method = await top('Change: Ladle into bowls.');
  const filing = await top('Lunch');
  expect(method).toBeLessThan(filing);
  expect(filing).toBeLessThan(await top(SAVE));
  await expect(page.getByRole('link', { name: 'The page it came from' })).toHaveAttribute(
    'href',
    'https://example.test/soup',
  );
  await expectSoundScreen(page);

  await page.getByRole('button', { name: 'Change: 3 leeks' }).click();
  const quantity = page.getByLabel('Quantity', { exact: true });
  await expect(quantity).toHaveAttribute('inputmode', 'decimal');
  await quantity.fill('lots');
  await expect(page.getByText('Use a number')).toBeVisible();
  await expect(page.getByRole('button', { name: SAVE })).toBeDisabled();
  await quantity.fill('4');
  await expect(page.getByText('4 leeks', { exact: true })).toBeVisible();

  await page.getByLabel(/^Something missing/).fill('Sea salt');
  await page.getByRole('button', { name: 'Add ingredient' }).click();
  await page.getByRole('button', { name: 'Dinner' }).click();
  await page.getByRole('button', { name: 'Lunch' }).click();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: SAVE }).click();
  await expect(page.getByText('Saved.')).toBeVisible();

  const [saved] = worker.sentTo('POST', CONFIRM) as [DraftContent];
  const { recipe } = agreed<Draft>('drafts-read');
  expect(saved.parts).toEqual([]);
  expect(saved.recipe).toEqual({
    ...recipe,
    typeOfMeal: ['Dinner'],
    ingredients: [
      { ...recipe.ingredients[0], quantity: 4 },
      recipe.ingredients[1],
      { id: 'sea-salt', item: 'Sea salt' },
    ],
  });
});

test('a draft arrives filed as suggested, and can be filed under a new name', async ({ page }) => {
  const worker = await signedInWith(page);
  const draft = realDraft();
  const recipe = { ...draft.recipe, typeOfMeal: ['Dinner'], timeOfYear: ['Winter'] };
  worker.answer('drafts-read', { status: 200, body: { ...draft, recipe } });
  await page.goto(DRAFT);
  await expect(page.getByText('Filed under: Dinner · Winter')).toBeVisible();
  await expect(page.getByText('Suggested. Edit it if it does not fit.')).toBeVisible();
  await page.getByRole('button', { name: EDIT }).click();
  await expect(page.getByText('What is ticked was suggested.')).toBeVisible();
  const winter = page.getByRole('button', { name: 'Winter' });
  await expect(winter).toHaveAttribute('aria-pressed', 'true');
  await winter.click();
  await page.getByRole('button', { name: 'Something else: Time of year' }).click();
  await page.getByLabel('Another time of year').fill('Harvest');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: SAVE }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  const [saved] = worker.sentTo('POST', CONFIRM) as [DraftContent];
  expect(saved.recipe).toMatchObject({ typeOfMeal: ['Dinner'], timeOfYear: ['Harvest'] });
});

test('an ingredient taken away takes what was typed about it too', async ({ page }) => {
  const worker = await signedInWith(page);
  worker.answer('drafts-read', { status: 200, body: realDraft() });
  await page.goto(DRAFT);
  await page.getByRole('button', { name: EDIT }).click();
  await page.getByRole('button', { name: 'Change: 3 leeks' }).click();
  const quantity = page.getByLabel('Quantity', { exact: true });
  await quantity.fill('1,500');
  await expect(page.getByRole('button', { name: SAVE })).toBeDisabled();
  await page.getByRole('button', { name: 'Remove: 3 leeks' }).click();
  await expect(page.getByRole('button', { name: SAVE })).toBeEnabled();

  await page.getByLabel(/^Something missing/).fill('leeks');
  await page.getByRole('button', { name: 'Add ingredient' }).click();
  await page.getByRole('button', { name: 'Change: leeks' }).click();
  await expect(quantity).toHaveValue('');
});

test('a draft that is refused says where it is wrong, and is still there', async ({ page }) => {
  const worker = await signedInWith(page);
  worker.answer('drafts-confirm', 'invalid');
  worker.answer('drafts-read', { status: 200, body: realDraft() });
  await page.goto(DRAFT);
  await page.getByRole('button', { name: SAVE }).click();
  await expect(page.getByText('It cannot be saved yet.')).toBeVisible();
  const step = page.getByRole('listitem').filter({ hasText: 'Simmer the leeks' });
  await expect(step).toContainText('timer must be longer than 0 minutes');
  await expect(page.getByRole('button', { name: SAVE })).toBeEnabled();

  // A line being put right stays open through another try, and the recipe can be shown again.
  await page.getByRole('button', { name: 'Change: 3 leeks' }).click();
  const quantity = page.getByLabel('Quantity', { exact: true });
  await page.getByRole('button', { name: SAVE }).click();
  await expect(page.getByText('It cannot be saved yet.')).toBeVisible();
  await expect(quantity).toBeVisible();
  await quantity.fill('lots');
  await page.getByRole('button', { name: 'Show it as the recipe' }).click();
  await expect(page.getByRole('button', { name: EDIT })).toBeVisible();
  await expect(page.getByRole('button', { name: SAVE })).toBeDisabled();
  await expect(page.getByText('Something typed cannot be used yet.')).toBeVisible();
});

test('a draft that uses a saved recipe shows it, and opens as its lines if that has gone', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  const draft = realDraft();
  const using = (id: string) => ({
    ...draft,
    recipe: { ...draft.recipe, parts: [{ recipe: id }] },
  });
  worker.answer('drafts-read', { status: 200, body: using('example-butter') });
  await page.goto(DRAFT);
  await expect(page.getByRole('button', { name: EDIT })).toBeVisible();
  const part = page.getByRole('link', { name: 'Example herb butter' });
  await expect(part).toHaveAttribute('href', '/recipes/example-butter');

  worker.answer('drafts-read', { status: 200, body: using('gone-since') });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Change: 3 leeks' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show it as the recipe' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: SAVE })).toBeEnabled();
  await expectSoundScreen(page);
});

test('a made-up draft can be looked at but not saved', async ({ page }) => {
  await signedInWith(page);
  await page.goto(DRAFT);
  await expect(page.getByText('This is an example, so it cannot be saved.')).toBeVisible();
  await expect(page.getByRole('button', { name: SAVE })).toBeDisabled();
});

test('throwing a draft away takes a second tap', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto(DRAFT);
  await page.getByRole('button', { name: 'Throw this draft away' }).click();
  await page.getByRole('button', { name: 'Keep it' }).click();
  expect(worker.sentTo('POST', '/drafts/draft-1/reject')).toEqual([]);
  await page.getByRole('button', { name: 'Throw this draft away' }).click();
  await page.getByRole('button', { name: 'Throw it away' }).click();
  await expect(page.getByText('The draft is gone. Nothing was saved.')).toBeVisible();
  expect(worker.sentTo('POST', '/drafts/draft-1/reject')).toHaveLength(1);
});
