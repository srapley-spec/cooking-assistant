import { expect, test } from '@playwright/test';
import roast from '../fixtures/recipes/example-roast.json' with { type: 'json' };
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
