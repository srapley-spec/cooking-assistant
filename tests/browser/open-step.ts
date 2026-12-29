import { test, type Page } from '@playwright/test';

export const isPhone = () => test.info().project.name.endsWith('phone');

/** Opens the steps of one thing: in place on a phone, beside the list on an iPad. */
export async function openStep(page: Page, text: string): Promise<void> {
  if (isPhone()) await page.getByRole('button', { name: `Show the steps: ${text}` }).click();
  else await page.getByRole('button', { name: text }).first().click();
}
