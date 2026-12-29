import { expect, test, type Page } from '@playwright/test';
import { recipes } from '../fixtures/index.ts';

const recipe = Object.keys(recipes)[0] ?? '';

/** Where a page says its icon is, by the kind of icon. */
const iconOf = (page: Page, rel: string): Promise<string | null> =>
  page.locator(`link[rel="${rel}"]`).getAttribute('href');

for (const [what, path] of [
  ['the app', '/'],
  ['a screen opened by its address', '/recipes/'],
  ['a recipe page', `/recipes/${recipe}`],
] as const) {
  test(`${what} has an icon for the tab and one for a home screen`, async ({ page }) => {
    await page.goto(path);
    const drawing = await page.request.get((await iconOf(page, 'icon')) ?? '');
    expect(drawing.headers()['content-type']).toContain('image/svg+xml');
    expect(await drawing.text()).toContain('<svg');
    const picture = await page.request.get((await iconOf(page, 'apple-touch-icon')) ?? '');
    expect(picture.headers()['content-type']).toContain('image/png');
  });
}
