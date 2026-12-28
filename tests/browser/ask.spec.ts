import { expect, test } from '@playwright/test';
import { signedInWith } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const PLAN = 'example-lunch-plan';
const STEP = 'example-roast/heat';
const ask = (about: Record<string, string>) => `/ask/?${new URLSearchParams(about).toString()}`;

test('a question about a step in a plan is answered beside the step', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto(ask({ plan: PLAN, step: STEP }));
  await expect(page.getByRole('heading', { name: 'Heat the main oven' })).toBeVisible();
  await page.getByRole('textbox').fill('How will I know it is done?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('This is a fixed example answer.')).toBeVisible();
  expect(worker.sentTo('POST', '/assistant')).toEqual([
    {
      job: 'ask-step',
      text: 'How will I know it is done?',
      context: { plan: PLAN, step: STEP },
    },
  ]);
  await expectSoundScreen(page);
});

test('while cooking, the step comes from the cook', async ({ page }) => {
  const worker = await signedInWith(page);
  await page.goto(ask({ cook: 'example-1', step: STEP }));
  await expect(page.getByText('Put a shelf in the middle.')).toBeVisible();
  expect(worker.queries('/cooks/example-1/state')).toHaveLength(1);
});

test('the way out to a voice assistant shows its words and the way back', async ({
  page,
  context,
}) => {
  await signedInWith(page);
  await context.route('https://claude.ai/**', (route) => route.fulfill({ body: 'Elsewhere' }));
  await page.goto(ask({ plan: PLAN, step: STEP }));
  const elsewhere = context.waitForEvent('page');
  await page.getByRole('button', { name: 'Open Claude' }).click();
  expect((await elsewhere).url()).toContain('What+should+I+do+next');
  await expect(page.getByText('Now in Claude')).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'I’m back' }).click();
  await expect(page.getByRole('button', { name: 'Open Claude' })).toBeVisible();
});

test('a step that has gone, or an address without one, says so', async ({ page }) => {
  await signedInWith(page);
  await page.goto(ask({ plan: PLAN, step: 'example-roast/gone' }));
  await expect(page.getByText('This step is no longer in the plan.')).toBeVisible();
  await page.goto('/ask/');
  await expect(page.getByText('This address does not say what to open.')).toBeVisible();
});
