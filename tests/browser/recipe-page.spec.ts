import { expect, test } from '@playwright/test';
import roast from '../fixtures/recipes/example-roast.json' with { type: 'json' };
import { signedInWith } from './contract-worker.ts';
import { expectSoundScreen } from './screen.ts';

const PATH = `/recipes/${roast.id}`;

test('a recipe page is complete without any script, and is sound', async ({ page }) => {
  await page.route('**/*.js', (route) => route.abort());
  await page.goto(PATH);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(roast.name);
  for (const { text } of roast.steps) {
    await expect(page.getByText(text, { exact: true })).toBeVisible();
  }
  await expectSoundScreen(page);
});

test('its markup is a schema.org recipe', async ({ page }) => {
  await page.goto(PATH);
  const markup = await page.locator('script[type="application/ld+json"]').textContent();
  expect(JSON.parse(markup ?? '')).toMatchObject({ '@type': 'Recipe', name: roast.name });
});

test('it has a plain text copy', async ({ request }) => {
  const response = await request.get(`${PATH}.txt`);
  expect(response.headers()['content-type']).toContain('text/plain');
  expect(await response.text()).toContain(roast.name);
});

const NOT_LISTED = 'Not on your equipment list:';

test("the equipment is held to the kitchen's own list for somebody signed in", async ({ page }) => {
  await signedInWith(page);
  await page.goto(PATH);
  await expect(page.getByText('Equipment you need')).toBeVisible();
  // The example kitchen has the oven and the probes, and no roasting tin.
  await expect(page.getByText(NOT_LISTED)).toBeVisible();
  await expect(page.locator(':text("Not on your") ~ ul li')).toHaveText(['Roasting tin']);
  await expect(page.getByText('Main oven: 160°C fan, then 200°C fan')).toBeVisible();
  await expect(page.getByText('2 temperature probes')).toBeVisible();
  await expectSoundScreen(page);
});

test('nobody signed in is told only what the recipe needs', async ({ page }) => {
  await page.goto(PATH);
  await expect(page.getByText('Roasting tin', { exact: true })).toBeVisible();
  await expect(page.getByText(NOT_LISTED)).toHaveCount(0);
});
