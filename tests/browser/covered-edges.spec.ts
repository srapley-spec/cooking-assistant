/** The clock, the camera and the line at the foot of an iPhone or iPad cover the edges of the page. */
import { expect, test, type Page } from '@playwright/test';
import { inventCook, inventWorker, signIn } from './invented-cook.ts';
import { inventHousehold } from './invented-home.ts';
import { inventWeek, LUNCH } from './invented-week.ts';
import { agreeHowMuch } from './screen.ts';

const CLOCK = 59;
const FOOT = 34;
const FIRST_STEP = inventCook().steps[0]?.text ?? '';

// Only Chromium can pretend that part of the screen is covered.
test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium can cover the edges.');

async function coverEdges(page: Page, left = 0): Promise<void> {
  const tools = await page.context().newCDPSession(page);
  await tools.send('Emulation.setSafeAreaInsetsOverride', {
    insets: { top: CLOCK, bottom: FOOT, left },
  });
}

/** How much taller the page is than the screen. */
const spare = (page: Page): Promise<number> =>
  page.locator('html').evaluate(({ clientHeight, scrollHeight }) => scrollHeight - clientHeight);

/** What can be seen where the clock is. It has to be the same picture wherever the page is scrolled. */
const behindClock = (page: Page): Promise<Buffer> =>
  page.screenshot({
    clip: { x: 0, y: 0, width: page.viewportSize()?.width ?? 0, height: CLOCK },
  });

async function expectPlainBehindClock(page: Page): Promise<void> {
  const atTheTop = await behindClock(page);
  for (const down of [150, 300]) {
    await page.evaluate(`scrollTo(0, ${down})`);
    expect((await behindClock(page)).equals(atTheTop), `plain when scrolled ${down}`).toBe(true);
  }
}

for (const path of ['/', '/recipes/', '/recipes/example-roast', '/add/', '/people/', '/kitchen/']) {
  test(`${path} starts below the clock and scrolls behind a plain strip`, async ({ page }) => {
    await inventHousehold(page);
    await page.goto(path);
    const title = page.getByRole('heading', { level: 1 });
    const uncovered = await title.boundingBox();
    await coverEdges(page);
    await expect
      .poll(async () => (await title.boundingBox())?.y)
      .toBeCloseTo((uncovered?.y ?? 0) + CLOCK, 0);
    await expectPlainBehindClock(page);
  });
}

test('the main links are clear of both covered edges', async ({ page }) => {
  await inventHousehold(page);
  await page.goto('/');
  await coverEdges(page);
  const links = page.getByRole('navigation', { name: 'Main' }).getByRole('link');
  await expect
    .poll(async () => (await links.first().boundingBox())?.y ?? 0)
    .toBeGreaterThanOrEqual(CLOCK);
  const height = page.viewportSize()?.height ?? 0;
  for (const link of await links.filter({ visible: true }).all()) {
    const box = await link.boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height - FOOT);
  }
});

for (const path of ['/cook/', '/now/']) {
  test(`the live cook at ${path} is clear of the clock, at the top and scrolled`, async ({
    page,
  }) => {
    await inventWorker(page);
    await page.goto(path);
    await signIn(page);
    await expect(page.getByText(FIRST_STEP).first()).toBeVisible();
    const before = await spare(page);
    const title = page.getByRole('heading', { level: 1 });
    const uncovered = await title.boundingBox();
    await coverEdges(page);
    await expect
      .poll(async () => (await title.boundingBox())?.y)
      .toBeCloseTo((uncovered?.y ?? 0) + CLOCK, 0);
    if (before === 0 && test.info().project.name.endsWith('ipad'))
      expect(await spare(page)).toBe(0);
    await expectPlainBehindClock(page);
  });
}

test('a message that stays in sight stays below the clock', async ({ page }) => {
  const household = await inventHousehold(page);
  household.broken = ['/drafts'];
  await page.goto('/');
  const message = page.getByRole('status').filter({ hasText: 'something may be missing' });
  await expect(message).toBeVisible();
  await coverEdges(page);
  await page.evaluate('scrollTo(0, 600)');
  await expect.poll(async () => (await message.boundingBox())?.y ?? 0).toBeGreaterThan(CLOCK);
});

test('the step that stays in sight stays below the clock', async ({ page }) => {
  test.skip(!test.info().project.name.endsWith('homeview'), 'Only this size keeps it in sight.');
  await inventWorker(page);
  await page.goto('/cook/');
  await signIn(page);
  await expect(page.getByText(FIRST_STEP).first()).toBeVisible();
  await coverEdges(page);
  await page.evaluate('scrollTo(0, 300)');
  const done = page.locator('.step-card').first();
  await expect.poll(async () => (await done.boundingBox())?.y ?? 0).toBeGreaterThan(CLOCK);
});

test('the Cook page ends above the line at the foot', async ({ page }) => {
  await inventWorker(page);
  await page.goto('/now/');
  await signIn(page);
  await expect(page.getByText(FIRST_STEP).first()).toBeVisible();
  await coverEdges(page);
  await page.evaluate('scrollTo(0, document.documentElement.scrollHeight)');
  const height = page.viewportSize()?.height ?? 0;
  const last = page.getByRole('main').locator('> *').last();
  await expect
    .poll(async () => {
      const box = await last.boundingBox();
      return (box?.y ?? 0) + (box?.height ?? height);
    })
    .toBeLessThanOrEqual(height - FOOT);
});

test('the title is clear of a camera at the side', async ({ page }) => {
  await inventHousehold(page);
  await page.goto('/');
  await coverEdges(page, CLOCK);
  const title = page.getByRole('heading', { level: 1 });
  await expect.poll(async () => (await title.boundingBox())?.x ?? 0).toBeGreaterThan(CLOCK);
});

test('the stages of a meal stay below the clock, and a message stays below them', async ({
  page,
  viewport,
}) => {
  test.skip(viewport?.height === 640, 'The kitchen wall shows only the cook.');
  const week = await inventWeek(page);
  await page.goto(`/shop/?id=${LUNCH}`);
  await signIn(page);
  await agreeHowMuch(page);
  await expect(page.getByText(/^Made for the/)).toBeVisible();
  await coverEdges(page);
  // Short enough that the list scrolls on an iPad too.
  await page.setViewportSize({ width: viewport?.width ?? 0, height: 500 });
  week.refuseWith = { status: 500, json: null };
  await page.getByRole('checkbox').last().click();
  const message = page.getByText('Something went wrong. Try again.');
  await expect(message).toBeVisible();
  await page.evaluate('scrollTo(0, 400)');

  const row = page.getByRole('navigation', { name: 'Steps for this meal' });
  await expect.poll(async () => (await row.boundingBox())?.y).toBeCloseTo(CLOCK, 0);
  const stages = await row.boundingBox();
  const said = await message.boundingBox();
  expect(said?.y).toBeGreaterThanOrEqual((stages?.y ?? 0) + (stages?.height ?? 0));
  await expect(message).toBeInViewport();
  await expectPlainBehindClock(page);
});
