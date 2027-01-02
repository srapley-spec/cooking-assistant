/** The whole app in one page: the real screens and the real Worker code, with no network at all. */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { build } from 'vite';
import { agreeHowMuch } from './screen.ts';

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
    await page.getByRole('button', { name: 'Save it' }).click();
    await expect(page.getByText(/^Example lunch, /)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Done', exact: true })).toBeVisible();
  };
  await page.getByRole('link', { name: 'Open the cook' }).click();
  await expect(page.getByText('As the step needs').first()).toBeVisible();
  await finish();

  await open(page, 'Home');
  await page.getByRole('link', { name: 'Open the plan' }).last().click();
  await agreeHowMuch(page);
  await page.getByRole('button', { name: /start the cook/ }).click();
  await finish();

  await page.getByRole('link', { name: 'Done', exact: true }).click();
  // Both are kept, and nothing on Home asks for more about either.
  await expect(page.getByRole('link', { name: /Saved/ })).toHaveCount(2);
  await expect(page.getByRole('link', { name: /Meals with no record yet/ })).toHaveCount(0);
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
  await open(page, 'Home');
  await expect(page.getByText('Slice the leeks')).toHaveCount(0);
  await page.goBack();
  await expect(page.getByText('Slice the leeks').first()).toBeVisible();
});

const STAGES = ['Choose', 'Adjust', 'Plan', 'Shop', 'Cook', 'After'];
const stages = (page: Page) => page.getByRole('navigation', { name: 'Steps for this meal' });
const openStage = async (page: Page, name: string) => {
  await stages(page)
    .getByRole('link', { name: new RegExp(`^${name}`) })
    .click();
  // It says where you are, and every other stage is still one tap away.
  await expect(stages(page).locator('[aria-current=step]')).toHaveText(new RegExp(name));
  await expect(stages(page).getByRole('link')).toHaveCount(STAGES.length);
};

test('from a running cook every stage opens, back and forward, and the cook is as it was', async ({
  page,
}) => {
  await openPreview(page);
  await page.getByRole('link', { name: 'Open the cook' }).click();
  const progress = page.getByText(/^\d+ of \d+ done$/);
  const before = await progress.innerText();
  for (const stage of [...STAGES].reverse()) await openStage(page, stage);
  await expect(stages(page).getByRole('link', { name: 'Cook under way' })).toBeVisible();
  for (const stage of STAGES.slice(0, -1)) await openStage(page, stage);
  await expect(progress).toHaveText(before);
});

test('looking ahead from a meal that is only planned shows each stage and starts nothing', async ({
  page,
}) => {
  await openPreview(page);
  await page.getByRole('link', { name: 'Open the plan' }).last().click();
  await openStage(page, 'After');
  await expect(page.getByText('this meal has not been cooked')).toBeVisible();
  await openStage(page, 'Cook');
  await expect(page.getByText(/^Not started yet\./)).toBeVisible();
  await expect(page.getByRole('button', { name: /Simmer the leeks/ })).toBeVisible();
  // Another meal is being cooked, so this leads there and offers no way to start a second.
  await expect(page.getByRole('button', { name: 'Start the cook' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Open the meal being cooked' }).click();
  await expect(stages(page).getByRole('link', { name: 'Cook under way' })).toBeVisible();
});

test('a menu nobody has planned still opens every stage, to see what will be there', async ({
  page,
}) => {
  await openPreview(page);
  await page
    .getByRole('link', { name: /2 courses/ })
    .first()
    .click();
  for (const stage of STAGES.slice(1)) {
    await openStage(page, stage);
    await expect(page.getByText('this meal has not been planned')).toBeVisible();
  }
  await openStage(page, 'Choose');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Example lunch');
});

test('the cook of a meal that is over says so, whether or not another is being cooked', async ({
  page,
}) => {
  await openPreview(page);
  const openFinished = async () => {
    await open(page, 'Home');
    await page.getByRole('link', { name: /Saved/ }).first().click();
    await openStage(page, 'Cook');
  };
  await page.getByRole('link', { name: 'Open the cook' }).click();
  await page.getByRole('button', { name: 'Finish the cook' }).click();
  await page.getByRole('button', { name: 'Save it' }).click();
  await expect(page.getByText(/^Example lunch, /)).toBeVisible();
  await openFinished();
  await expect(page.getByText('This cook has finished.')).toBeVisible();
  await expect(page.getByText(/^Not started yet/)).toHaveCount(0);

  await open(page, 'Home');
  await page.getByRole('link', { name: 'Open the plan' }).last().click();
  await agreeHowMuch(page);
  await page.getByRole('button', { name: /start the cook/ }).click();
  await expect(page.getByRole('button', { name: 'Finish the cook' })).toBeVisible();
  await page.goBack();
  await openFinished();
  await expect(page.getByText('This meal has been cooked.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Say how it went' })).toBeVisible();
  await expect(page.getByText(/^Not started yet/)).toHaveCount(0);
});

test('a dish put on a day shares one shopping list, and its food is spare once it is taken off', async ({
  page,
}) => {
  await openPreview(page);
  await open(page, 'Week');
  await page.getByRole('button', { name: 'Add a meal for today' }).click();
  await page.getByLabel('Search your recipes').fill('soup');
  await page.getByRole('button', { name: 'Add Example soup' }).click();
  const soup = page.getByRole('region', { name: 'Example soup', exact: true });
  await expect(soup).toContainText('0 of');
  await soup.getByRole('link', { name: /^Shop/ }).click();
  const leeks = page.getByRole('checkbox', { name: /leeks/ });
  await leeks.check();
  await expect(
    page.getByRole('region', { name: 'In the house' }).getByRole('checkbox'),
  ).toHaveCount(1);
  await page.getByRole('link', { name: 'The list for every meal' }).click();
  await expect(page.getByRole('checkbox', { name: /leeks/ })).toHaveCount(1);

  await open(page, 'Week');
  await soup.getByRole('button', { name: 'Remove: Example soup' }).click();
  await soup.getByRole('button', { name: 'Remove Example soup' }).click();
  await expect(page.getByText('Example soup taken off today.')).toBeVisible();
});
