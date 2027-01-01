/** Talking a recipe over before it is saved: "I have plain flour, no self-raising". */
import type { AssistantReply, Draft, DraftContent, Said } from '@cooking-assistant/core';
import { expect, test, type Page } from '@playwright/test';
import { agreed, signedInWith, type ContractWorker } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const DRAFT = '/drafts/?id=draft-1';
const ASKED = 'I have onions but no leeks.';
const SAVE = 'I’ve checked it: save the recipe';
const DONE = 'I have used the onions instead.';
const PUT_BACK = '/drafts/draft-1/put-back';

const turn = (asked: string, answer: string): Said[] => [
  { by: 'person', text: asked },
  { by: 'assistant', text: answer },
];

const before: Draft = { ...agreed<Draft>('drafts-read'), example: false, revision: 0 };
const after: Draft = {
  ...before,
  revision: 1,
  said: turn(ASKED, DONE),
  recipe: {
    ...before.recipe,
    ingredients: before.recipe.ingredients.map((one) =>
      one.id === 'leeks' ? { ...one, item: 'onions' } : one,
    ),
  },
  changed: {
    asked: ASKED,
    changes: [
      {
        title: 'Example new soup: leeks: item',
        ...{ before: 'leeks', after: 'onions', reason: 'You have onions.' },
      },
    ],
  },
};
const reply: AssistantReply = { ...agreed<AssistantReply>('assistant-change-draft') };

const shows = (worker: ContractWorker, draft: Draft) =>
  worker.answer('drafts-read', { status: 200, body: draft });
const answers = (worker: ContractWorker, over: Partial<AssistantReply>) =>
  worker.answer('assistant-change-draft', {
    status: 200,
    body: { v: 1, usage: reply.usage, ...over },
  });
const ingredient = (page: Page, item: string) =>
  page.getByRole('listitem').filter({ hasText: new RegExp(`^3 ?${item}`) });
const box = (page: Page) => page.getByRole('textbox', { name: /^Type it/ });
const talk = (page: Page) => page.getByRole('region', { name: 'Talk it over' });
const say = async (page: Page, words: string) => {
  await box(page).fill(words);
  await page.getByRole('button', { name: 'Send' }).click();
};
const changed = (page: Page) => page.getByRole('region', { name: 'What was changed' });

async function opened(page: Page): Promise<ContractWorker> {
  const worker = await signedInWith(page);
  shows(worker, before);
  await page.goto(DRAFT);
  await expect(page.getByRole('heading', { name: 'Example new soup', exact: true })).toBeVisible();
  return worker;
}

test('an ingredient is swapped by saying so, and the recipe is saved as changed', async ({
  page,
}) => {
  const worker = await opened(page);
  await page.getByRole('button', { name: 'Ask about it or change something' }).click();
  await expect(box(page)).toBeInViewport();
  await expectSoundScreen(page);
  shows(worker, after);
  answers(worker, { draft: { id: 'draft-1' }, answer: DONE });
  await say(page, ASKED);
  await expect(talk(page)).toContainText(DONE);
  await expect(page.getByText(DONE)).toBeInViewport();
  const { recipe, parts } = before;
  expect(worker.sentTo('POST', '/assistant')).toEqual([
    { job: 'change-draft', text: ASKED, context: { draft: 'draft-1', revision: 0, recipe, parts } },
  ]);
  await expect(changed(page)).toContainText('onions');
  await expect(changed(page)).toContainText('Why: You have onions.');
  await expect(ingredient(page, 'onions')).toBeVisible();
  await expectSoundScreen(page);

  await page.getByRole('button', { name: SAVE }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  const [saved] = worker.sentTo('POST', '/drafts/draft-1/confirm') as [DraftContent];
  expect(saved.recipe).toEqual(after.recipe);
});

test('a request typed where an ingredient goes is offered as a change, not added', async ({
  page,
}) => {
  const worker = await opened(page);
  await page.getByRole('button', { name: 'Edit the recipe' }).click();
  await page.getByLabel(/^Something missing/).fill(ASKED);
  await page.getByRole('button', { name: 'Add ingredient' }).click();
  await expect(page.getByText('reads like something to change')).toBeVisible();
  await expect(page.getByRole('button', { name: `Change: ${ASKED}` })).toHaveCount(0);
  await expectSoundScreen(page);
  shows(worker, after);
  answers(worker, { draft: { id: 'draft-1' }, answer: DONE });
  await page.getByRole('button', { name: 'Ask for this change' }).click();
  await expect(page.getByText(DONE)).toBeInViewport();
  expect(worker.sentTo('POST', '/assistant')).toMatchObject([{ text: ASKED }]);
  await expect(page.getByRole('button', { name: 'Change: 3 onions' })).toBeVisible();

  // Somebody who means it can still add it.
  await page.getByLabel(/^Something missing/).fill('my spice mix');
  await page.getByRole('button', { name: 'Add ingredient' }).click();
  await page.getByRole('button', { name: 'Add it as an ingredient' }).click();
  await expect(page.getByRole('button', { name: 'Change: my spice mix' })).toBeVisible();
});

test('a change can be taken back', async ({ page }) => {
  const worker = await signedInWith(page);
  shows(worker, after);
  await page.goto(DRAFT);
  await expect(changed(page)).toBeVisible();
  shows(worker, before);
  await page.getByRole('button', { name: 'Put it back as it was' }).click();
  await expect(ingredient(page, 'leeks')).toBeVisible();
  await expect(changed(page)).toHaveCount(0);
  expect(worker.sentTo('POST', PUT_BACK)).toEqual([{ revision: 1 }]);
});

test('questions go back and forth, each with the ones before, and nothing typed is lost', async ({
  page,
}) => {
  const worker = await opened(page);
  await page.getByRole('button', { name: 'Edit the recipe' }).click();
  await page.getByLabel(/^Something missing/).fill('Sea salt');
  await page.getByRole('button', { name: 'Add ingredient' }).click();
  const [question, answer] = ['Would onions do?', 'Yes. They are sweeter than leeks.'];
  const first = turn(question, answer);
  shows(worker, { ...before, said: first });
  answers(worker, { answer });
  await say(page, question);
  await expect(page.getByText(answer)).toBeInViewport();
  await expect(box(page)).toHaveValue('');
  await expect(changed(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Change: Sea salt' })).toBeVisible();

  shows(worker, { ...after, said: [...first, ...turn(ASKED, DONE)] });
  answers(worker, { draft: { id: 'draft-1' }, answer: DONE });
  await say(page, ASKED);
  await expect(page.getByText(DONE)).toBeVisible();
  await expect(changed(page)).toBeVisible();
  await expect(page.getByText(answer)).toBeHidden();
  await page.getByText('What was said before').click();
  await expect(page.getByText(answer)).toBeVisible();
  await expect(page.getByText(question)).toBeVisible();
  await expectSoundScreen(page);
  expect(worker.sentTo('POST', '/assistant')).toHaveLength(2);
});

test('words that could not be sent stay in the box', async ({ page }) => {
  const worker = await opened(page);
  worker.answer('assistant-change-draft', {
    status: 503,
    body: { error: { code: 'unavailable', message: 'The assistant gave no answer.' } },
  });
  await say(page, ASKED);
  await expect(box(page)).toHaveValue(ASKED);
  await expect(page.getByRole('button', { name: 'Send' })).toBeEnabled();
  await expect(page.getByRole('button', { name: SAVE })).toBeEnabled();
});

test('a page left while the change is worked out waits for it on coming back', async ({ page }) => {
  const worker = await opened(page);
  const work = { v: 1, id: 'w1', job: 'change-draft', asked: ASKED, at: before.at };
  worker.answer('assistant-change-draft', {
    status: 202,
    body: { v: 1, work: { id: 'w1' } },
  });
  worker.answer('assistant-work-read', { status: 200, body: { ...work, state: 'working' } });
  await say(page, ASKED);
  await expect(page.getByText('You can leave this page')).toBeVisible();
  await expect(page.getByRole('button', { name: SAVE })).toBeDisabled();

  await page.goto('/');
  await page.goto(DRAFT);
  await expect(page.getByText('You can leave this page')).toBeVisible();
  await expect(page.getByRole('button', { name: SAVE })).toBeDisabled();
  await expectSoundScreen(page);
  shows(worker, after);
  const done = { state: 'done', reply: { draft: { id: 'draft-1' } } };
  worker.answer('assistant-work-read', { status: 200, body: { ...work, ...done } });
  await expect(changed(page)).toBeVisible();
  await expect(page.getByRole('button', { name: SAVE })).toBeEnabled();
});
