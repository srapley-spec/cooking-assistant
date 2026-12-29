/** The clock, the camera and the line at the foot of an iPhone or iPad cover the edges of the page. */
import { expect, test, type Page } from '@playwright/test';
import { inventCook, inventWorker, signIn } from './invented-cook.ts';
import { inventHousehold } from './invented-home.ts';
import { inventStore, PLAN } from './invented-store.ts';

const CLOCK = 59;
const FOOT = 34;
const FIRST_STEP = inventCook().steps[0]?.text ?? '';

// Only Chromium can pretend that part of the screen is covered.
test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium can cover the edges.');

async function coverEdges(page: Page): Promise<void> {
  const tools = await page.context().newCDPSession(page);
  await tools.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: CLOCK, bottom: FOOT } });
}

/** How much taller the page is than the screen. */
const spare = (page: Page): Promise<number> =>
  page.locator('html').evaluate(({ clientHeight, scrollHeight }) => scrollHeight - clientHeight);

/** Whether anything but the plain strip, or the sidebar's own colour, is behind the clock. */
const behindClock = (page: Page): Promise<string[]> =>
  page.evaluate(`[0.1, 0.5, 0.9].flatMap((across) =>
    [1, ${CLOCK / 2}, ${CLOCK - 1}].map(
      (down) => document.elementFromPoint(innerWidth * across, down)?.closest('body *')?.className ?? '',
    ),
  ).filter((name) => name !== '' && name !== 'navigation')`);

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
    expect(await behindClock(page)).toEqual([]);
    await page.evaluate('scrollTo(0, 300)');
    expect(await behindClock(page)).toEqual([]);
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
    expect(await behindClock(page)).toEqual([]);
    if (before === 0 && test.info().project.name.endsWith('ipad'))
      expect(await spare(page)).toBe(0);
    await page.evaluate('scrollTo(0, 300)');
    expect(await behindClock(page)).toEqual([]);
  });
}

test('the stages of a meal stay below the clock, and a message stays below them', async ({
  page,
  viewport,
}) => {
  test.skip(viewport?.height === 640, 'The kitchen wall shows only the cook.');
  const home = await inventStore(page);
  await page.goto(`/shop/?id=${PLAN}`);
  await signIn(page);
  await coverEdges(page);
  // Short enough that the list scrolls on an iPad too.
  await page.setViewportSize({ width: viewport?.width ?? 0, height: 500 });
  home.refuseWith = { status: 500, json: null };
  await page.getByRole('checkbox').last().click();
  const message = page.getByText('Something went wrong. Try again.');
  await expect(message).toBeVisible();
  await page.evaluate('scrollTo(0, 400)');

  const row = page.getByRole('navigation', { name: 'Steps for this meal' });
  await expect.poll(async () => (await row.boundingBox())?.y).toBeCloseTo(CLOCK, 0);
  expect(await behindClock(page)).toEqual([]);
  const stages = await row.boundingBox();
  const said = await message.boundingBox();
  expect(said?.y).toBeGreaterThanOrEqual((stages?.y ?? 0) + (stages?.height ?? 0));
  await expect(message).toBeInViewport();
});
