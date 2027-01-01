/** How much a dish makes is asked before it is cooked: for the people eating, or from what there is. */
import type { Plan, PlanTimeline } from '@cooking-assistant/core';
import { expect, test, type Page } from '@playwright/test';
import { timelineOf } from '../fixtures/invent.ts';
import { TOKEN } from './invented-cook.ts';
import { inventWeek, SOUP } from './invented-week.ts';
import { expectSoundScreen } from './screen.ts';

test.use({ timezoneId: 'Europe/London' });
test.skip(({ viewport }) => viewport?.height === 640, 'The kitchen wall shows only the cook.');

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const have = (page: Page, label = 'How many you have') => page.getByLabel(label);

/** A week whose meals are timed by the same code as the Worker's. */
async function open(page: Page, address: string, change: (plan: Plan) => void = () => undefined) {
  await page.addInitScript((token) => localStorage.setItem('device-token', token), TOKEN);
  const week = await inventWeek(page);
  week.plans.filter(({ id }) => id === SOUP).forEach(change);
  await page.route('**/api/v1/plans/*/timeline', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-2);
    const plan = week.plans.find((one) => one.id === id);
    if (!plan) return route.fallback();
    const answer: Omit<PlanTimeline, 'timeline'> = {
      ...{ clashes: [], needs: [], equipmentLabels: {}, kitchen: 'home', marks: {}, started: {} },
    };
    return route.fulfill({ json: { v: 1, ...answer, timeline: timelineOf(plan) } });
  });
  await page.route('**/api/v1/cooks/active', (route) => route.fulfill({ status: 204 }));
  await page.goto(address);
  return week;
}

test('cooking a saved recipe asks first, and the steps take what was said', async ({ page }) => {
  const week = await open(page, '/recipes/example-soup');
  await button(page, 'Cook this').click();
  await expect(button(page, 'For the people eating')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/^That is .*1½ leeks/)).toBeVisible();
  await button(page, 'One more person').click();
  await expect(page.getByText(/^That is .*2¼ leeks/)).toBeVisible();

  await button(page, 'From what I have').click();
  await have(page).fill('');
  await expect(button(page, 'Cook it now')).toBeDisabled();
  await have(page).fill('6');
  await expect(page.getByText(/^That is 6 leeks/)).toBeVisible();
  await expectSoundScreen(page);
  await button(page, 'Cook it now').click();
  await page.waitForURL(/\/cook\/\?id=added-/);
  expect(week.plans.at(-1)).toMatchObject({
    amounts: { 'example-soup': { by: 'ingredient', ingredient: 'leeks', quantity: 6 } },
  });
  // It is not asked again, and the steps take that much.
  await expect(page.getByText('Made from 6 leeks.')).toBeVisible();
  await expect(page.getByText('6 leeks, in all').first()).toBeVisible();
  await expect(button(page, 'Start the cook')).toBeEnabled();
});

test('a dish made to a size starts from the recipe, and says what a change needs', async ({
  page,
}) => {
  await open(page, '/recipes/example-batch-puddings');
  await button(page, 'Cook this').click();
  await expect(button(page, 'From what I have')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/smaller than it was written/)).toHaveCount(0);
  await button(page, 'For the people eating').click();
  await expect(page.getByText(/smaller than it was written/)).toBeVisible();
  await expectSoundScreen(page);
});

test('a meal put on a day without saying cannot be started until somebody has', async ({
  page,
}) => {
  const week = await open(page, `/plan/?id=${SOUP}`);
  const start = button(page, 'Skip shopping: start the cook');
  await expect(start).toBeDisabled();
  await expect(page.getByText('Say how much to make first.')).toBeVisible();
  await expectSoundScreen(page);
  await button(page, 'Make this much').click();
  await expect(page.getByText(/^Made for the .* eating\.$/)).toBeVisible();
  await expect(start).toBeEnabled();
  expect(week.plans.find(({ id }) => id === SOUP)?.amounts).toEqual({
    'example-soup': { by: 'people' },
  });
  // It can still be changed.
  await button(page, 'Change how much').click();
  await button(page, 'From what I have').click();
  await have(page).fill('3');
  await button(page, 'Make this much').click();
  await expect(page.getByText('Made from 3 leeks.')).toBeVisible();
});

test('the shopping list asks too, and is made again from the answer', async ({ page }) => {
  const week = await open(page, `/shop/?id=${SOUP}`);
  await expect(button(page, 'Next: start the cook')).toBeDisabled();
  await button(page, 'Make this much').click();
  await expect(button(page, 'Next: start the cook')).toBeEnabled();
  expect(week.plans.find(({ id }) => id === SOUP)?.amounts).toBeDefined();
});
