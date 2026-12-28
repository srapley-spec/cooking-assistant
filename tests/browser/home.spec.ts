import { expect, test } from '@playwright/test';
import site from '../../packages/site/site.config.json' with { type: 'json' };
import { expectSoundScreen } from './screen.ts';

test('Home opens, is titled, and is sound', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(site.name);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(site.name);
  await expectSoundScreen(page);
});
