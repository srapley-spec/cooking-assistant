/** What every screen must satisfy, whatever is on it (docs/test-plan.md N11 and N12). */
import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

const THEMES = ['light', 'dark'] as const;

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    'document.documentElement.scrollWidth - document.documentElement.clientWidth',
  );
  expect(overflow, 'the page scrolls sideways').toBe(0);
}

export async function expectSoundScreen(page: Page): Promise<void> {
  await expectNoSidewaysScroll(page);
  for (const colorScheme of THEMES) {
    await page.emulateMedia({ colorScheme });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations, `accessibility in ${colorScheme}`).toEqual([]);
  }
}
