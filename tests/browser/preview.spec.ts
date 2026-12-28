/** The whole app in one page: the real screens and the real Worker code, with no network at all. */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { build } from 'vite';

const HERE = 'https://preview.invalid/';
const PREVIEW = fileURLToPath(new URL('../../packages/preview/', import.meta.url));
/** As strict as the strictest place it has to open in. */
const NOTHING_OUTSIDE =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:";

let html = '';
test.beforeAll(async ({ browserName }, { project, workerIndex }) => {
  // Each worker has its own, so that none reads a file another is writing.
  const outDir = `${PREVIEW}dist/${browserName}-${project.name}-${workerIndex}`;
  await build({ configFile: `${PREVIEW}vite.config.ts`, build: { outDir }, logLevel: 'error' });
  html = await readFile(`${outDir}/index.html`, 'utf8');
});

async function openPreview(page: Page): Promise<string[]> {
  const asked: string[] = [];
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url !== HERE) {
      asked.push(url);
      return route.abort();
    }
    const headers = { 'content-security-policy': NOTHING_OUTSIDE };
    return route.fulfill({ body: html, contentType: 'text/html', headers });
  });
  await page.goto(HERE);
  await expect(page.getByText('This is a preview with invented recipes')).toBeVisible();
  return asked;
}

const open = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('link', { name, exact: true }).click();

test('a meal goes from the plan to the cook to saying how it went, with no network', async ({
  page,
}) => {
  const asked = await openPreview(page);
  const finish = async () => {
    await page.getByRole('button', { name: 'Finish the cook' }).click();
    await page.getByRole('button', { name: 'Finish now' }).click();
    await expect(page.getByText('This cook has finished.')).toBeVisible();
  };
  await page.getByRole('link', { name: 'Open the cook' }).click();
  await expect(page.getByText('As the step needs').first()).toBeVisible();
  await finish();

  await page.goBack();
  await page.getByRole('link', { name: 'Open the plan' }).click();
  await page.getByRole('button', { name: /start the cook/ }).click();
  await finish();
  await page.getByRole('link', { name: 'Say how it went' }).click();
  await expect(page.getByText(/^Example lunch, /)).toBeVisible();

  await open(page, 'Home');
  await expect(page.getByRole('link', { name: /Meals with no record yet/ })).toContainText('1');
  expect(asked).toEqual([]);
});

test('a recipe opens, and Back returns to it from another screen', async ({ page }) => {
  await openPreview(page);
  await open(page, 'Recipes');
  await page
    .getByRole('link', { name: /Example soup/ })
    .first()
    .click();
  await expect(page.getByText('Slice the leeks').first()).toBeVisible();
  await open(page, 'Kitchen');
  await expect(page.getByText('Slice the leeks')).toHaveCount(0);
  await page.goBack();
  await expect(page.getByText('Slice the leeks').first()).toBeVisible();
});
