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

/** Agrees to the likely amounts, which comes before anything can be started. */
export const agreeHowMuch = (page: Page): Promise<void> =>
  page.getByRole('button', { name: 'Make this much' }).click();
