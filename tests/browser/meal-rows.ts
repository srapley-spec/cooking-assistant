import type { Page } from '@playwright/test';

/** The page of a saved meal keeps each part in a row. This opens them, by their titles. */
export async function openRows(page: Page, ...titles: string[]): Promise<void> {
  for (const title of titles) {
    await page.locator('summary').filter({ hasText: title }).click();
  }
}
