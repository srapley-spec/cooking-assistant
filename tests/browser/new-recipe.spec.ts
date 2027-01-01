import type { AssistantReply, AssistantRequest, Draft, Household } from '@cooking-assistant/core';
import { expect, test, type Page } from '@playwright/test';
import { agreed, signedInWith, type ContractWorker } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const HAVE = 'Leeks, potatoes and half a tub of cream to use up.';
const idea = (name: string, more: object = {}) => ({
  ...{ name, about: 'Good on a cold day.', minutes: 40, uses: ['leeks', 'cream'] },
  ...more,
});
const reply = (answer: string, ...ideas: ReturnType<typeof idea>[]): AssistantReply => ({
  ...agreed<AssistantReply>('assistant-ideas'),
  ...{ answer, ideas, example: false },
});
const answering = (worker: ContractWorker, body: AssistantReply) =>
  worker.answer('assistant-ideas', { status: 200, body });
const lastSent = (worker: ContractWorker) =>
  worker.sentTo('POST', '/assistant').at(-1) as AssistantRequest<'ideas'>;

async function say(page: Page, words: string, button: string): Promise<void> {
  await page.getByRole('textbox').fill(words);
  await page.getByRole('button', { name: button, exact: true }).click();
}

/** It is always asked how much to make before anything is written. */
const writeIt = (page: Page) => page.getByRole('button', { name: 'Write it', exact: true }).click();

async function withIdeas(page: Page): Promise<ContractWorker> {
  const worker = await signedInWith(page);
  const soup = idea('Example soup', { recipe: 'example-soup' });
  answering(worker, reply('Is the oven free?', idea('Leek pie'), soup));
  await page.goto('/new-recipe/');
  await say(page, HAVE, 'Suggest ideas');
  await expect(page.getByText('Is the oven free?')).toBeVisible();
  await expect(page.getByText('Not checked for gluten')).toHaveCount(1);
  return worker;
}

test('what you have becomes ideas, an answer back changes them, and one becomes a draft', async ({
  page,
}) => {
  const worker = await withIdeas(page);
  expect(lastSent(worker)).toEqual({ job: 'ideas', text: HAVE, context: {} });
  const bar = page.getByRole('navigation', { name: 'Main' });
  const place = bar.getByRole('link', { name: 'Get ideas for what to cook' });
  await expect(place).toHaveAttribute('aria-current', 'page');
  await expectSoundScreen(page);

  answering(worker, reply('These are done on the hob.', idea('Leek and potato soup')));
  await say(page, 'No oven.', 'Send');
  await expect(page.getByText('These are done on the hob.')).toBeVisible();
  expect(lastSent(worker).context?.said?.map(({ by }) => by)).toEqual(['person', 'assistant']);
  await expect(page.getByText('Earlier ideas: Leek pie, Example soup')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Write this recipe: Leek pie' })).toBeHidden();
  await expect(page.getByText('8 messages left')).toBeVisible();
  await expectSoundScreen(page);

  const draft = agreed<Draft>('drafts-read');
  const recipe = { ...draft.recipe, untested: true };
  worker.answer('drafts-read', { status: 200, body: { ...draft, recipe } });
  await page.getByRole('button', { name: 'Write this recipe: Leek and potato soup' }).click();
  await writeIt(page);
  await expect(page).toHaveURL(/\/drafts\/\?id=/);
  await expect(page.getByText('nobody has cooked it')).toBeVisible();
  const asked = lastSent(worker);
  expect(asked.job).toBe('invent');
  expect(asked.text).toContain('Leek and potato soup');
  expect(asked.context?.said).toHaveLength(4);
});

test('an earlier idea can still be chosen', async ({ page }) => {
  const worker = await withIdeas(page);
  answering(worker, reply('How about this?', idea('Leek and potato soup')));
  await say(page, 'Something else.', 'Send');
  await page.getByText('Earlier ideas:').click();
  await page.getByRole('button', { name: 'Write this recipe: Leek pie' }).click();
  await writeIt(page);
  await expect(page).toHaveURL(/\/drafts\/\?id=/);
  expect(lastSent(worker).text).toContain('Leek pie');
});

test('somebody who knows what they want skips the ideas', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto('/add/');
  await page.getByRole('main').getByRole('link', { name: 'Get ideas for what to cook' }).click();
  await expect(page.getByRole('button', { name: 'Suggest ideas' })).toBeDisabled();
  await expect(page.getByText('With nobody picked, nobody’s needs count.')).toBeVisible();
  await page.getByRole('button', { name: 'Robin' }).click();
  await expectSoundScreen(page);
  await say(page, 'A traybake for four.', 'Write the recipe');
  await writeIt(page);
  await expect(page).toHaveURL(/\/drafts\/\?id=/);
  expect(worker.sentTo('POST', '/assistant')).toEqual([
    {
      job: 'invent',
      text: 'A traybake for four.',
      context: {
        coming: { ids: ['robin'], others: 0 },
        howMuch: { by: 'people', people: 4 },
      },
    },
  ]);
});

test('it starts as for whoever usually eats here, and a visitor counts once picked', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  const { household } = agreed<{ household: Household }>('people-read');
  const kit = { id: 'kit', name: 'Kit', eatsHere: true };
  const people = [...household.people.filter(({ id }) => id !== 'kit'), kit];
  worker.answer('people-read', {
    status: 200,
    body: { v: 1, revision: 1, household: { ...household, people } },
  });
  await page.goto('/new-recipe/');
  const chip = (name: string) => page.getByRole('button', { name });
  await expect(chip('Kit')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip('Robin')).toHaveAttribute('aria-pressed', 'false');
  const left = page.getByText('Not counted: Robin (No celery). Pick them if they’re eating.');
  await expect(left).toBeVisible();
  await expectSoundScreen(page);
  await chip('Robin').click();
  await expect(left).toHaveCount(0);
  await say(page, 'A traybake.', 'Suggest ideas');
  await expect(page.getByText('For Robin and Kit.')).toBeVisible();
  expect(lastSent(worker).context).toMatchObject({
    coming: { ids: ['kit', 'robin'], others: 0 },
  });
});

test('looking at a recipe you have does not lose the conversation, and starting again does', async ({
  page,
}) => {
  await withIdeas(page);
  await page.getByRole('link', { name: 'Open the recipe: Example soup' }).click();
  await expect(page).toHaveURL(/\/recipes\/example-soup/);
  await page.goto('/new-recipe/');
  await expect(page.getByText('Is the oven free?')).toBeVisible();
  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(page.getByText('For example')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Is the oven free?')).toHaveCount(0);
});

test('when it fails the words are kept, and nothing is used up', async ({ page }) => {
  const worker = await withIdeas(page);
  worker.answer('assistant-ideas', {
    status: 429,
    body: { v: 1, error: { code: 'cap-reached', message: 'Used up.' } },
  });
  await say(page, 'No oven.', 'Send');
  await expect(page.getByText('used this month’s allowance')).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveValue('No oven.');
  await expect(page.getByText('9 messages left')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Write this recipe: Leek pie' })).toBeEnabled();
});

test('signing out forgets the conversation, for whoever uses the screen next', async ({ page }) => {
  const worker = await withIdeas(page);
  worker.answer('assistant-ideas', {
    status: 401,
    body: { v: 1, error: { code: 'unauthorised', message: 'Signed out' } },
  });
  await say(page, 'No oven.', 'Send');
  await expect(page.getByText('Is the oven free?')).toHaveCount(0);
  const kept = () => page.evaluate(() => Object.keys(sessionStorage));
  await expect.poll(kept).toEqual([]);
});

test('after the last message an idea can still be written', async ({ page }) => {
  await withIdeas(page);
  for (let sent = 1; sent < 10; sent += 1) await say(page, `Message ${sent}`, 'Send');
  await expect(page.getByText('That is all 10 messages.')).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Write this recipe: Leek pie' }).last(),
  ).toBeEnabled();
});

for (const [when, answer] of [
  ['before anybody is listed', { status: 200, body: { v: 1, revision: 0, household: null } }],
  ['when the list cannot be fetched', { status: 503, body: agreed('drafts-read', 'not-found') }],
] as const)
  test(`it works ${when}`, async ({ page }) => {
    const worker = await signedInWith(page);
    worker.answer('people-read', answer);
    await page.goto('/new-recipe/');
    await page.getByRole('textbox').fill(HAVE);
    await expect(page.getByRole('button', { name: 'Suggest ideas' })).toBeEnabled();
    await expect(page.getByText('Who is eating?')).toHaveCount(0);
  });

test('asked for 5 bananas, the recipe is written for 5 bananas, or for what they say instead', async ({
  page,
}) => {
  const worker = await signedInWith(page);
  await page.goto('/new-recipe/');
  await say(page, 'A cake for 5 ripe bananas', 'Write the recipe');
  const pressed = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(pressed('From what I have')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('What you have')).toHaveValue('ripe bananas');
  await expectSoundScreen(page);
  expect(worker.sentTo('POST', '/assistant')).toEqual([]);

  // Nothing is lost by not going on.
  await pressed('Not yet').click();
  await expect(page.getByRole('textbox')).toHaveValue('A cake for 5 ripe bananas');
  await pressed('Write the recipe').click();
  await page.getByLabel('How much', { exact: true }).fill('');
  await expect(pressed('Write it')).toBeDisabled();
  await page.getByLabel('How much', { exact: true }).fill('3');
  await writeIt(page);
  await expect(page).toHaveURL(/\/drafts\/\?id=/);
  expect(lastSent(worker).context).toEqual({
    howMuch: { by: 'ingredient', item: 'ripe bananas', quantity: 3 },
  });
});
