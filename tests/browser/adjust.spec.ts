import type { AssistantReply, Proposal } from '@cooking-assistant/core';
import { expect, test } from '@playwright/test';
import { agreed, signedInWith, type ContractWorker } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const PLAN = 'example-lunch-plan';
const ADJUST = `/adjust/?plan=${PLAN}`;
const ACCEPT = 'Accept: Crisp the skin for longer';
const ACCEPT_PATH = '/proposals/proposal-1/accept';

/** The first agreed proposal, which is still waiting. */
const waiting = (): Proposal[] =>
  agreed<{ proposals: Proposal[] }>('proposals-list').proposals.slice(0, 1);
const showing = (worker: ContractWorker, proposals: Proposal[]) =>
  worker.answer('proposals-list', { status: 200, body: { v: 1, proposals } });

test('asking for a change brings back a proposal, and accepting it saves it', async ({ page }) => {
  const worker = await signedInWith(page);
  showing(worker, []);
  await page.goto(ADJUST);
  await expect(page.getByText(/^4 dishes · 6 people/)).toBeVisible();
  await expect(page.getByText(/^Nothing has come back yet/)).toBeVisible();

  showing(worker, waiting());
  await page.getByRole('textbox').fill('Crisp the skin for longer.');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('1 change to check on this screen.')).toBeVisible();
  expect(worker.sentTo('POST', '/assistant')).toEqual([
    { job: 'adjust', text: 'Crisp the skin for longer.', context: { plan: PLAN } },
  ]);
  expect(worker.queries('/proposals').at(-1)).toBe(`?plan=${PLAN}`);

  const proposal = page.getByRole('listitem').filter({ hasText: 'The skin was pale last time.' });
  await expect(proposal).toContainText('Before: 10 minutes');
  await expect(proposal).toContainText('After: 12 minutes');
  await expectSoundScreen(page);
  expect(worker.sentTo('POST', ACCEPT_PATH)).toEqual([]);

  await page.getByRole('button', { name: ACCEPT }).click();
  await expect(proposal.getByText('Accepted')).toBeVisible();
  await expect(page.getByRole('button', { name: ACCEPT })).toHaveCount(0);
  expect(worker.sentTo('POST', ACCEPT_PATH)).toHaveLength(1);
});

test('a rejected change is marked, and nothing is accepted', async ({ page }) => {
  const worker = await signedInWith(page);
  showing(worker, waiting());
  await page.goto(ADJUST);
  await page.getByRole('button', { name: 'Reject: Crisp the skin for longer' }).click();
  await expect(page.getByText('Rejected, nothing changed')).toBeVisible();
  expect(worker.sentTo('POST', ACCEPT_PATH)).toEqual([]);
});

test('a change that has gone out of date says so and cannot be accepted', async ({ page }) => {
  const worker = await signedInWith(page);
  showing(worker, waiting());
  worker.answer('proposals-accept', 'conflict');
  await page.goto(ADJUST);
  await page.getByRole('button', { name: ACCEPT }).click();
  await expect(page.getByText('Changed since this was proposed. Ask again')).toBeVisible();
  await expect(page.getByRole('button', { name: ACCEPT })).toHaveCount(0);
});

test('a made-up proposal cannot be accepted', async ({ page }) => {
  const worker = await signedInWith(page);
  showing(
    worker,
    waiting().map((one) => ({ ...one, example: true })),
  );
  await page.goto(ADJUST);
  await expect(page.getByText('This is an example, so it cannot be accepted.')).toBeVisible();
  await expect(page.getByRole('button', { name: ACCEPT })).toBeDisabled();
});

test('when nothing can be changed, the assistant’s own reason is shown', async ({ page }) => {
  const worker = await signedInWith(page);
  const reply = agreed<AssistantReply>('assistant-adjust');
  worker.answer('assistant-adjust', {
    status: 200,
    body: { ...reply, proposals: [], answer: 'That is already in the plan.' },
  });
  await page.goto(ADJUST);
  await page.getByRole('textbox').fill('Crisp it');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('That is already in the plan.')).toBeVisible();
});

test('the plan is one tap away, so this step can be skipped', async ({ page }) => {
  await signedInWith(page);
  await page.goto(ADJUST);
  await expect(page.getByRole('link', { name: 'Next: see the plan' })).toHaveAttribute(
    'href',
    `/plan/?id=${PLAN}`,
  );
});
