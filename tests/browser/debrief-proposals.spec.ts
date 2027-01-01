/** What an assistant proposed after a meal, as it is shown before anybody says yes. */
import type { Proposal } from '@cooking-assistant/core';
import { expect, test } from '@playwright/test';
import { agreed, signedInWith } from './contract-worker.ts';

const DEBRIEF = '/debrief/?id=example-1';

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
