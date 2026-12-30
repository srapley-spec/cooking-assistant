/** From a recipe to cooking it: now, or on a day, without finding it again in Week. */
import type { PlanTimeline } from '@cooking-assistant/core';
import { expect, test, type Page } from '@playwright/test';
import { timelineOf } from '../fixtures/invent.ts';
import { cards } from './cards.ts';
import { signedOutWith } from './contract-worker.ts';
import { TOKEN } from './invented-cook.ts';
import { inventWeek } from './invented-week.ts';
import { expectSoundScreen } from './screen.ts';

const ID = 'example-soup';
const NAME = 'Example soup';
const OWN_PAGE = `/recipes/${ID}`;

test.use({ timezoneId: 'Europe/London' });
test.skip(({ viewport }) => viewport?.height === 640, 'The kitchen wall shows only the cook.');

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** A week whose meals are timed by the same code as the Worker's. */
async function openRecipe(page: Page, address = OWN_PAGE) {
  await page.addInitScript((token) => localStorage.setItem('device-token', token), TOKEN);
  const week = await inventWeek(page);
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

const startsOf = ({ store }: Awaited<ReturnType<typeof openRecipe>>) =>
  store.changes.filter((change) => change.startsWith('POST /cooks'));

test('cook it now shows the steps timed from now, and starts nothing until asked', async ({
  page,
}) => {
  const week = await openRecipe(page);
  await button(page, 'Cook this').click();
  await expectSoundScreen(page);
  expect(week.changes).toEqual([]);
  await button(page, 'Cook it now').click();
  await page.waitForURL(/\/cook\/\?id=added-/);
  await expect(page.getByText(/^Not started yet/)).toBeVisible();
  // It is 09:00: five minutes to get ready, then the leeks.
  await expect(page.getByText('09:05')).toBeVisible();
  expect(week.plans.at(-1)).toMatchObject({ date: '2031-01-04', name: NAME });
  expect(startsOf(week)).toEqual([]);
  await button(page, 'Start the cook').click();
  await expect.poll(() => startsOf(week)).toHaveLength(1);
});

test('going back and asking again does not put it on today twice', async ({ page }) => {
  const week = await openRecipe(page);
  const before = week.plans.length;
  for (let time = 0; time < 2; time += 1) {
    await page.goto(OWN_PAGE);
    await button(page, 'Cook this').click();
    await button(page, 'Cook it now').click();
    await page.waitForURL(/\/cook\//);
  }
  expect(week.plans).toHaveLength(before + 1);
});

test('it goes on a day from its page, with Undo and the way to change it', async ({ page }) => {
  const week = await openRecipe(page);
  const before = week.plans.length;
  await button(page, 'Cook this').click();
  await button(page, 'Wed 8 Jan').click();
  await expect(
    page.getByText(/^Example soup added to Wednesday, for 2 people at 18:30/),
  ).toBeVisible();
  expect(week.plans.at(-1)).toMatchObject({ date: '2031-01-08' });
  // The day is shown as chosen, and a second tap on it is not a second meal.
  await expect(button(page, 'Wed 8 Jan')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Wed 8 Jan').click();
  expect(week.plans).toHaveLength(before + 1);
  await expect(page.getByRole('link', { name: 'Choose who and when' })).toHaveAttribute(
    'href',
    `/menu/?plan=${week.plans.at(-1)?.id}`,
  );
  await expectSoundScreen(page);
  await button(page, 'Undo that').click();
  await expect(page.getByText(/added to Wednesday/)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Choose who and when' })).toHaveCount(0);
  expect(week.plans).toHaveLength(before);
  await expect(button(page, 'Wed 8 Jan')).toHaveAttribute('aria-pressed', 'false');
  expect(startsOf(week)).toEqual([]);
});

test('if it cannot be saved it says so, and stays on the recipe', async ({ page }) => {
  const week = await openRecipe(page);
  week.refuseWith = { status: 500, json: null };
  await button(page, 'Cook this').click();
  await button(page, 'Cook it now').click();
  await expect(page.getByText(/^Something went wrong/)).toBeVisible();
  await expect(page).toHaveURL(OWN_PAGE);
});

test('a recipe shown as a card has it too', async ({ page }) => {
  const week = await openRecipe(page, `/recipes/?as=cards&open=${ID}`);
  const card = cards(page).getByRole('group', { name: new RegExp(`: ${NAME}$`) });
  await card.getByRole('button', { name: 'Cook this' }).click();
  await expectSoundScreen(page);
  await card.getByRole('button', { name: 'Sun 5 Jan' }).click();
  await expect(card.getByText(/^Example soup added to Sunday/)).toBeVisible();
  expect(week.plans.at(-1)).toMatchObject({ date: '2031-01-05' });
});

test('somebody not signed in is not offered it', async ({ page }) => {
  await signedOutWith(page);
  await page.goto(OWN_PAGE);
  await expect(page.getByRole('heading', { name: NAME })).toBeVisible();
  await expect(button(page, 'Cook this')).toHaveCount(0);
});
