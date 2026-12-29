import { MAX_RECIPE_PHOTOS, type Draft, type DraftContent } from '@cooking-assistant/core';
import { expect, test } from '@playwright/test';
import { agreed, isJpeg, OTHER_PHOTO, PHOTO, signedInWith } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const DRAFT = '/drafts/?id=draft-1';
const CONFIRM = '/drafts/draft-1/confirm';

/** The agreed draft is marked as made up, which cannot be saved. This is the same one, as if real. */
function realDraft(): Draft {
  return { ...agreed<Draft>('drafts-read'), example: false };
}
const SAVE = 'I’ve checked it: save the recipe';

const PHOTOS = 'Take or choose photos';
const MAKE = 'Make the recipe';
const photos = (count: number) => Array.from({ length: count }, () => PHOTO);
const NOT_A_PHOTO = {
  name: 'list.png',
  mimeType: 'image/png',
  buffer: Buffer.from('not a photo'),
};

test('a photo and a link are the two main ways to add a recipe', async ({ page }) => {
  await signedInWith(page);
  await page.goto('/add/');
  const photo = await page.locator('label', { hasText: PHOTOS }).boundingBox();
  const link = await page.getByRole('button', { name: 'Paste a link' }).boundingBox();
  const words = await page.getByRole('button', { name: 'Describe it in words' }).boundingBox();
  expect(link).toMatchObject({ width: photo?.width, height: photo?.height });
  expect(words?.height).toBeLessThan(link?.height ?? 0);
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
  await expect(page.getByText('Draft ready.')).toBeVisible();
  await expect(page.getByText('This is an example reply.')).toBeVisible();
  expect(worker.sentTo('POST', '/assistant')).toEqual([
    {
      job: 'capture',
      text: 'This one: https://example.test/soup.',
      context: { link: 'https://example.test/soup' },
    },
  ]);
  await expectSoundScreen(page);
  await page.getByRole('link', { name: 'Check the draft' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Check the draft');
  await expect(page.getByText('Check it against')).toBeVisible();
  expect(worker.sentTo('POST', CONFIRM)).toEqual([]);
});

test('a photo can be sent with no words, as a JPEG', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto('/add/');
  await page.getByLabel(PHOTOS).setInputFiles(PHOTO);
  await page.getByRole('button', { name: MAKE }).click();
  await expect(page.getByText('Draft ready.')).toBeVisible();
  const [request] = worker.sentTo('POST', '/assistant') as [
    { images: { type: string; data: string }[] },
  ];
  expect(request.images.map(isJpeg)).toEqual([true]);
});

test('several photos are sent as one recipe, in the order they were added', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto('/add/');
  await page.getByLabel(PHOTOS).setInputFiles(photos(2));
  await expect(page.getByRole('img', { name: /^Photo/ })).toHaveCount(2);
  await page.getByLabel('Add another page').setInputFiles(OTHER_PHOTO);
  await expect(page.getByRole('img', { name: 'Photo 3' })).toBeVisible();
  await expectSoundScreen(page);
  const last = await page.getByRole('img', { name: 'Photo 3' }).getAttribute('src');
  await page.getByRole('button', { name: 'Remove photo 1' }).click();
  await expect(page.getByRole('img', { name: /^Photo/ })).toHaveCount(2);
  expect(worker.sentTo('POST', '/assistant')).toEqual([]);

  await page.getByRole('button', { name: MAKE }).click();
  await expect(page.getByText('Draft ready.')).toBeVisible();
  const requests = worker.sentTo('POST', '/assistant') as [
    { images: { type: string; data: string }[] },
  ];
  expect(requests).toHaveLength(1);
  const [{ images }] = requests;
  expect(images.map(isJpeg)).toEqual([true, true]);
  expect(last).toContain(images[1]?.data);
  expect(images[0]?.data).not.toBe(images[1]?.data);

  await page.getByRole('button', { name: 'Add another recipe' }).click();
  await expect(page.getByLabel(PHOTOS)).toBeEnabled();
  await expect(page.getByRole('img', { name: /^Photo/ })).toHaveCount(0);
});

test('a recipe takes no more photos than the most it can have', async ({ page }) => {
  await signedInWith(page);
  await page.goto('/add/');
  await page.getByLabel(PHOTOS).setInputFiles(photos(MAX_RECIPE_PHOTOS + 1));
  await expect(page.getByText('The rest were left out.')).toBeVisible();
  await expect(page.getByRole('img', { name: /^Photo/ })).toHaveCount(MAX_RECIPE_PHOTOS);
  await expect(page.getByLabel('Add another page')).toHaveCount(0);
});

test('a file that is not a photo is left out by name, and the others are kept', async ({
  page,
}) => {
  await signedInWith(page);
  await page.goto('/add/');
  await page.getByLabel(PHOTOS).setInputFiles(NOT_A_PHOTO);
  await expect(page.getByText('list.png could not be read as a photo')).toBeVisible();
  await page.getByLabel(PHOTOS).setInputFiles([NOT_A_PHOTO, PHOTO]);
  await expect(page.getByRole('img', { name: /^Photo/ })).toHaveCount(1);
  await expect(page.getByText('list.png could not be read as a photo')).toBeVisible();
});

test('when the allowance is spent it says so, and the words are kept', async ({ page }) => {
  const worker = await signedInWith(page);
  worker.answer('assistant-capture', {
    status: 429,
    body: agreed('assistant-adjust', 'cap-reached'),
  });
  await page.goto('/add/');
  await page.getByRole('button', { name: 'Describe it in words' }).click();
  await page.getByRole('textbox').fill('Leek soup');
  await page.getByRole('button', { name: MAKE }).click();
  await expect(page.getByText('used this month’s allowance')).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveValue('Leek soup');
  await expect(page.getByRole('button', { name: MAKE })).toBeEnabled();
});

test('photos are kept when the assistant does not answer', async ({ page }) => {
  const worker = await signedInWith(page);
  worker.answer('assistant-capture-photos', {
    status: 503,
    body: agreed('assistant-adjust', 'unavailable'),
  });
  await page.goto('/add/');
  await page.getByLabel(PHOTOS).setInputFiles(photos(2));
  await page.getByRole('button', { name: MAKE }).click();
  await expect(page.getByText('The assistant is not available.')).toBeVisible();
  await expect(page.getByRole('img', { name: /^Photo/ })).toHaveCount(2);
  await expect(page.getByRole('button', { name: MAKE })).toBeEnabled();

  await page.getByRole('button', { name: 'Remove photo 2' }).click();
  await page.getByRole('button', { name: 'Remove photo 1' }).click();
  await page.getByRole('button', { name: 'Paste a link' }).click();
  await expect(page.getByRole('textbox')).toBeVisible();
  await expect(page.getByText('The assistant is not available.')).toHaveCount(0);
});

test('nothing can be sent until every chosen photo is ready', async ({ page }) => {
  await signedInWith(page);
  await page.goto('/add/');
  await page.getByLabel(PHOTOS).setInputFiles(PHOTO);
  const make = page.getByRole('button', { name: MAKE });
  await expect(make).toBeEnabled();
  await page.evaluate(`{
    const open = window.createImageBitmap;
    const held = new Promise((resolve) => (window.finishPhotos = resolve));
    window.createImageBitmap = (photo) => held.then(() => open(photo));
  }`);
  await page.getByLabel('Add another page').setInputFiles(OTHER_PHOTO);
  await expect(page.getByText('Getting the photos ready…')).toBeVisible();
  await expect(make).toBeDisabled();
  await page.evaluate('window.finishPhotos()');
  await expect(page.getByRole('img', { name: 'Photo 2' })).toBeVisible();
  await expect(make).toBeEnabled();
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
  await expect(page.getByText('Check: The page did not say how long.')).toBeVisible();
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

test('an ingredient taken away takes what was typed about it too', async ({ page }) => {
  const worker = await signedInWith(page);
  worker.answer('drafts-read', { status: 200, body: realDraft() });
  await page.goto(DRAFT);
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
