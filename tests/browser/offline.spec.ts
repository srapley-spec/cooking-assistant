import { expect, test } from '@playwright/test';
import { TOKEN } from './invented-cook.ts';
import { inventMeal } from './invented-meal.ts';

test.use({ serviceWorkers: 'allow' });

test('a cook opened before opens again with no signal', async ({ page, context }) => {
  await page.goto('/cook/');
  await page.evaluate('navigator.serviceWorker.ready');
  await context.setOffline(true);
  // What this device keeps from a cook it has already shown.
  const held = JSON.stringify({ cook: inventMeal(), heardAt: Date.now() });
  await page.evaluate(
    `localStorage.setItem('device-token', ${JSON.stringify(TOKEN)});
     localStorage.setItem('live-cook', ${JSON.stringify(held)});`,
  );
  await page.reload();
  await expect(page.getByRole('status').first()).toContainText('Not connected since');
  await expect(page.getByText('Put the example parsnips in the oven').first()).toBeVisible();
});
