/** Changing a saved recipe for good, from its card. */
import type { AssistantReply, Proposal } from '@cooking-assistant/core';
import { expect, test, type Page } from '@playwright/test';
import { recipes } from '../fixtures/index.ts';
import { agreed, signedInWith, type ContractWorker } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const ID = 'example-soup';
const NAME = recipes[ID]?.name ?? '';
const CHANGE = `/change/?recipe=${ID}`;
const TOGETHER = '/proposals/accept';
const DECLARED = `/recipes/${ID}/declared`;

const reply = agreed<AssistantReply & { proposals: [Proposal] }>('assistant-change-recipe');
const suggestion = (over: Partial<Proposal>): Proposal => ({
  ...reply.proposals[0],
  example: false,
  ...over,
});
const fewer = suggestion({
  id: 'fewer',
  title: `${NAME}: leeks: quantity`,
  ...{ before: '3', after: '2', reason: 'You asked for fewer.' },
  change: { recipe: ID, path: 'ingredients/leeks/quantity', value: 2 },
});
const sooner = suggestion({
  id: 'sooner',
  title: `${NAME}: Simmer the leeks in the stock: time`,
  ...{ before: '20 minutes', after: '15 minutes', reason: 'Fewer leeks soften sooner.' },
  cautions: ['It is part of Example supper, so it changes there too.'],
  change: { recipe: ID, path: 'steps/simmer/minutes', value: 15 },
});

const waiting = (worker: ContractWorker, proposals: Proposal[]) =>
  worker.answer('proposals-list', { status: 200, body: { v: 1, proposals } });
const listing = (entries: string[]) => ({
  status: 201,
  body: { ...agreed<object>('recipes-declare'), entries },
});
const save = (page: Page) => page.getByRole('button', { name: 'Change this recipe' });
const AS_NEW = '/proposals/accept-as-new';
const leeks = (page: Page) => page.getByRole('listitem').filter({ hasText: /^\d ?leeks/ });

async function opened(page: Page, proposals: Proposal[]): Promise<ContractWorker> {
  const worker = await signedInWith(page);
  waiting(worker, proposals);
  await page.goto(CHANGE);
  await expect(page.getByRole('heading', { name: NAME, exact: true })).toBeVisible();
  return worker;
}

test('a recipe is changed from its card: say it, see it, save it together', async ({ page }) => {
  const worker = await signedInWith(page);
  waiting(worker, []);
  await page.goto(`/recipes/${ID}`);
  await page.getByRole('link', { name: 'Change this recipe' }).click();
  await expect(page).toHaveURL(CHANGE);
  await expect(page.getByText(/^What would change is shown here/)).toBeVisible();

  waiting(worker, [fewer, sooner]);
  worker.answer('assistant-change-recipe', {
    status: 200,
    body: { ...reply, proposals: [fewer, sooner], example: false },
  });
  await page.getByRole('textbox', { name: /^Type it/ }).fill('Use fewer leeks.');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText(/^2 changes to check/)).toBeVisible();
  expect(worker.sentTo('POST', '/assistant')).toEqual([
    { job: 'change-recipe', text: 'Use fewer leeks.', context: { recipe: ID } },
  ]);
  expect(worker.queries('/proposals').at(-1)).toBe(`?recipe=${ID}`);
  await expect(page.getByText('It is part of Example supper')).toBeVisible();
  await expect(leeks(page)).toContainText('3');
  await expectSoundScreen(page);
  expect(worker.sentTo('POST', TOGETHER)).toEqual([]);

  await save(page).click();
  await expect(page.getByText('Accepted')).toHaveCount(2);
  await expect(save(page)).toHaveCount(0);
  await expect(leeks(page)).toContainText('2');
  expect(worker.sentTo('POST', TOGETHER)).toEqual([{ ids: ['fewer', 'sooner'] }]);

  // Not the recipe's own page, which is old until the site is built again.
  await page.getByRole('link', { name: 'Open the recipe' }).click();
  await expect(page).toHaveURL(`/recipes/?open=${ID}`);
});

test('a change that is rejected is left out of what is saved', async ({ page }) => {
  const worker = await opened(page, [fewer, sooner]);
  await page.getByRole('button', { name: `Reject: ${sooner.title}` }).click();
  await save(page).click();
  await expect(page.getByText('Accepted')).toBeVisible();
  expect(worker.sentTo('POST', TOGETHER)).toEqual([{ ids: ['fewer'] }]);
});

test('if they cannot be saved it says nothing was, and the recipe is unchanged', async ({
  page,
}) => {
  const worker = await opened(page, [fewer]);
  worker.answer('proposals-accept-together', 'invalid');
  await save(page).click();
  await expect(page.getByText(/^Nothing was saved\. One of these is not safe/)).toBeVisible();
  worker.answer('proposals-accept-together', 'conflict');
  waiting(worker, [{ ...fewer, status: 'out-of-date' }]);
  await save(page).click();
  await expect(page.getByText(/^Nothing was saved\. Either the recipe has changed/)).toBeVisible();
  await expect(page.getByText('Changed since this was proposed. Ask again')).toBeVisible();
  await expect(leeks(page)).toContainText('3');
});

test('they can be saved as a new recipe instead, and this one stays as it is', async ({ page }) => {
  const worker = await opened(page, [fewer, sooner]);
  await page.getByRole('button', { name: 'Save as a new recipe' }).click();
  const name = page.getByRole('textbox', { name: 'Name of the new recipe' });
  await expect(name).toBeFocused();
  const send = page.getByRole('button', { name: 'Save the new recipe' });
  await expect(send).toBeDisabled();
  await name.fill('Light soup');
  await expectSoundScreen(page);
  worker.answer('proposals-accept-as-new', 'conflict');
  await send.click();
  await expect(page.getByText(/already a recipe with that name/)).toBeVisible();
  await expect(name).toHaveValue('Light soup');

  worker.answer('proposals-accept-as-new', 'ok');
  await send.click();
  await expect(page.getByText(/^Light soup is saved as a new recipe/)).toBeVisible();
  await expect(leeks(page)).toContainText('3');
  await expect(save(page)).toHaveCount(0);
  expect(worker.sentTo('POST', TOGETHER)).toEqual([]);
  expect(worker.sentTo('POST', AS_NEW).at(-1)).toEqual({
    ...{ ids: ['fewer', 'sooner'], recipe: ID },
    name: 'Light soup',
  });
  await page.getByRole('link', { name: 'Open the new recipe' }).click();
  await expect(page).toHaveURL(/^[^?]*\/recipes\/\?open=example-soup-with-less$/);
});

test('a made-up change cannot be saved', async ({ page }) => {
  await opened(page, [{ ...fewer, example: true }]);
  await expect(page.getByText('This is an example, so it cannot be accepted.')).toBeVisible();
  await expect(save(page)).toBeDisabled();
});

test('one thing it contains is added at a time, and taken off only after being asked', async ({
  page,
}) => {
  const worker = await opened(page, []);
  const contains = page.getByRole('region', { name: 'It contains' });
  await expect(contains.getByText(/^This recipe does not say/)).toBeVisible();
  worker.answer('recipes-declare', listing(['nuts', 'celery']));
  await contains.getByRole('textbox').fill('celery');
  await contains.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByText('Contains nuts and celery.')).toBeVisible();
  await contains.getByRole('button', { name: 'Take off celery' }).click();
  await expect(contains.getByText(/only once you have checked every ingredient/)).toBeVisible();
  await expectSoundScreen(page);
  expect(worker.sentTo('PUT', DECLARED)).toEqual([{ list: 'contains', entry: 'celery', on: true }]);
  worker.answer('recipes-declare', listing([]));
  await contains.getByRole('button', { name: 'Take off celery' }).click();
  await expect(page.getByText(/^Contains/)).toHaveCount(0);
  await expect(contains.getByText('It says there is nothing to look out for.')).toBeVisible();
  expect(worker.sentTo('PUT', DECLARED).at(-1)).toEqual({
    list: 'contains',
    entry: 'celery',
    on: false,
  });
});

test('an address about no recipe says so', async ({ page }) => {
  await signedInWith(page);
  await page.goto('/change/?recipe=none');
  await expect(page.getByText('This recipe is not here any more.')).toBeVisible();
});
