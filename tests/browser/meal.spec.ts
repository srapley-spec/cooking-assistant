import type { Household } from '@cooking-assistant/core';
import { expect, test } from '@playwright/test';
import { signIn } from './invented-cook.ts';
import { CONFLICT, inventStore, mealChanges, PLAN } from './invented-store.ts';
import { inventWeek } from './invented-week.ts';
import { agreeHowMuch, expectSoundScreen } from './screen.ts';

const MENU = '/menu/?id=example-lunch';
/** The first step of what is done beforehand for the puddings. */
const PUDDINGS = 'example-batch-puddings/batter';
const isPad = () => test.info().project.name.endsWith('ipad');

test.use({ timezoneId: 'Europe/London' });
test.skip(({ viewport }) => viewport?.height === 640, 'The kitchen wall shows only the cook.');

test('a menu can be read without signing in, and planning asks for it without losing a thing', async ({
  page,
}) => {
  const home = await inventStore(page);
  await page.goto(MENU);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Example lunch');
  await page.getByRole('switch', { name: 'Example soup' }).click();
  await expect(page.getByText('3 of 4 dishes chosen')).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Skip adjusting: build the plan' }).click();
  await signIn(page);
  await expect(page.getByText('3 of 4 dishes chosen')).toBeVisible();
  await page.getByRole('button', { name: 'Skip adjusting: build the plan' }).click();
  await expect(page).toHaveURL(`/plan/?id=${PLAN}`);
  expect(home.plan.courses.map(({ id }) => id)).toEqual(['main']);
});

test('naming who is coming counts how everyone likes things', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto(`${MENU}&plan=${PLAN}`);
  await signIn(page);
  await page.getByRole('button', { name: 'Robin' }).click();
  await page.getByRole('button', { name: 'Hill walkers' }).click();
  await page.getByRole('button', { name: 'One more person' }).click();
  await expect(page.getByText('6 people eating.')).toBeVisible();
  await expect(page.getByText(/how cooked: Crunchy \d, Soft \d/)).toBeVisible();
  await expect(page.getByText(/with no preference recorded/)).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Next: adjust this meal' }).click();
  await expect(page).toHaveURL(`/adjust/?plan=${PLAN}`);
  expect(home.changes.slice(-2)).toEqual([`PUT /plans/${PLAN}`, `PUT /plans/${PLAN}/coming`]);
  expect(home.plan.headCount).toBe(6);
});

test('a new meal starts with whoever usually eats here, and says whose needs are left out', async ({
  page,
}) => {
  const home = await inventStore(page);
  const usual = (one: { id: string }) => (one.id === 'kit' ? { ...one, eatsHere: true } : one);
  const { people = [] } = home.household ?? {};
  home.household = { ...home.household, people: people.map(usual) } as Household;
  await page.goto(MENU);
  await page.getByRole('button', { name: 'Skip adjusting: build the plan' }).click();
  await signIn(page);
  await expect(page.getByText('1 person eating.')).toBeVisible();
  const left = page.getByText('Not counted: Robin (No celery). Pick them if they’re eating.');
  await expect(left).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Robin', exact: true }).click();
  await expect(page.getByText('2 people eating.')).toBeVisible();
  await expect(left).toHaveCount(0);
});

test('the plan shows every step, what to check, and a step’s details', async ({ page }) => {
  const home = await inventStore(page);
  home.coming = { ids: ['robin'], others: 0 };
  await page.goto(`/plan/?id=${PLAN}`);
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Eat at 13:30');
  await expect(page.getByText('Check before serving')).toBeVisible();
  await expect(page.getByText(/^Robin, no celery: check Example soup/)).toBeVisible();
  const chop = page.getByRole('button', { name: /^\S+ Slice the leeks/ });
  await expect(chop).toContainText('4½ leeks');
  await expect(page.getByRole('button', { name: /160°C fan/ }).first()).toBeVisible();
  await expect(page.getByText(/^Not counted: Book club \(Vegetarian\)/)).toBeVisible();
  await page.getByRole('button', { name: /Simmer the leeks/ }).click();
  await expect(page.getByText('Take the soup off the hob.')).toBeVisible();
  if (isPad()) await expect(page.getByRole('region', { name: 'Selected step' })).toBeVisible();
  await expectSoundScreen(page);
});

test('an early step can be marked done and taken back, and a timed one is left to the cook', async ({
  page,
}) => {
  const home = await inventStore(page);
  await page.goto(`/plan/?id=${PLAN}`);
  await signIn(page);
  const batter = page.getByRole('button', { name: /Make the batter/ });
  await batter.click();
  await page.getByRole('button', { name: 'Mark as done' }).click();
  await expect(batter).toContainText('Done');
  expect(Object.values(home.marks).map(({ mark }) => mark)).toEqual(['done']);
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Not done after all' }).click();
  await expect(batter).toContainText('Not started');
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(batter).toContainText('Skipped');
  await page.getByRole('button', { name: /Simmer the leeks/ }).click();
  await expect(page.getByRole('button', { name: 'Mark as done' })).toHaveCount(0);
});

test('what is done beforehand starts with one tap, and says why when it cannot', async ({
  page,
}) => {
  const home = await inventStore(page);
  await page.goto(`/plan/?id=${PLAN}`);
  await signIn(page);
  const start = page.getByRole('button', { name: 'Start with timers: Example batch puddings' });
  await agreeHowMuch(page);
  await expect(start).toBeEnabled();
  const refusal = 'A cook is already in progress.';
  home.refuseWith = {
    status: 409,
    json: { v: 1, error: { code: 'conflict', message: refusal } },
  };
  await start.click();
  await expect(page.getByText(refusal)).toBeVisible();
  home.refuseWith = null;
  await expectSoundScreen(page);
  await start.click();
  await page.waitForURL(/\/cook\//);
  expect(Object.keys(home.started)).toEqual([PUDDINGS]);
});

test('what is under way beforehand leads to the cook, and is not offered again', async ({
  page,
}) => {
  const home = await inventStore(page);
  home.started = { [PUDDINGS]: { cook: 'example-cook', at: '2031-01-05T08:00:00+00:00' } };
  await page.goto(`/plan/?id=${PLAN}`);
  await signIn(page);
  await expect(page.getByRole('link', { name: 'Timers are running: open the cook' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Start with timers: .*puddings/ })).toHaveCount(0);
});

test('a planned meal is opened only once signed in, so that nothing is saved over it', async ({
  page,
}) => {
  const home = await inventStore(page);
  await page.goto(`${MENU}&plan=${PLAN}`);
  await signIn(page);
  const { headCount, date } = home.plan;
  await page.getByRole('switch', { name: 'Example soup' }).click();
  await page.getByRole('button', { name: /build the plan/ }).click();
  await page.waitForURL(/\/plan\//);
  expect(home.plan).toMatchObject({ headCount, date });
});

test('a planned meal cannot be changed until it has arrived, however slowly', async ({ page }) => {
  await inventStore(page);
  const arrived = Promise.withResolvers<undefined>();
  const saved = `**/api/v1/plans/${PLAN}`;
  await page.route(saved, async (route) => {
    await arrived.promise;
    await route.fallback();
  });
  await page.goto(`${MENU}&plan=${PLAN}`);
  const asked = page.waitForRequest(saved);
  await signIn(page);
  await asked;
  const dish = page.getByRole('switch', { name: 'Example soup' });
  await expect(dish).toHaveCount(0);
  arrived.resolve(undefined);
  await expect(dish).toBeVisible();
  await expect(page.getByLabel('Day', { exact: true })).toHaveValue('2031-01-05');
});

test('a meal with its day cleared cannot be planned, and says what is missing', async ({
  page,
}) => {
  const home = await inventStore(page);
  await page.goto(`${MENU}&plan=${PLAN}`);
  await signIn(page);
  await page.getByLabel('Day', { exact: true }).fill('');
  await expect(page.getByText('Choose the day.')).toBeVisible();
  await expect(page.getByRole('button', { name: /build the plan/ })).toBeDisabled();
  expect(mealChanges(home)).toEqual([]);
});

test('running late moves when the meal is eaten', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto(`/plan/?id=${PLAN}`);
  await signIn(page);
  await page.getByRole('button', { name: /15 minutes later/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Eat at 13:45');
  expect(home.plan.courses[0]?.serveAt).toBe('2031-01-05T12:45:00+00:00');
});

test('the prep of a whole meal can be moved to the day before, and back', async ({ page }) => {
  const home = await inventStore(page);
  home.canGetAhead = ['day-before', 'morning'];
  await page.goto(`/plan/?id=${PLAN}`);
  await signIn(page);
  const when = page.getByRole('group', { name: 'When to do the prep' });
  await expect(when.getByRole('button', { name: 'With the cooking', pressed: true })).toBeVisible();
  await expectSoundScreen(page);
  await when.getByRole('button', { name: 'The day before' }).click();
  await expect(when.getByRole('button', { name: 'The day before', pressed: true })).toBeVisible();
  expect(home.plan.ahead).toBe('day-before');
  await when.getByRole('button', { name: 'With the cooking' }).click();
  await expect(when.getByRole('button', { name: 'With the cooking', pressed: true })).toBeVisible();
  expect(home.plan).not.toHaveProperty('ahead');
});

// Registered as proof of F13 under this name. Since D192 a tick means "in the house", so unticking
// is how something that is not there after all goes back to what is to be bought.
test('what is in the house is unticked, and the rest can be copied', async ({ page }) => {
  const week = await inventWeek(page);
  week.have = new Set([`${PLAN}/leeks-count`, `${PLAN}/butter-g`]);
  await page.goto(`/shop/?id=${PLAN}`);
  await signIn(page);
  await expect(page.getByRole('button', { name: 'Add 9 new to Reminders' })).toBeVisible();
  await page.getByRole('checkbox', { name: /^4\.5 leeks/ }).uncheck();
  await expect.poll(() => [...week.have]).toEqual([`${PLAN}/butter-g`]);
  await page.getByRole('button', { name: 'Add 10 new to Reminders' }).click();
  const copy = page.getByLabel('The list, to copy');
  await expect(copy).toHaveValue(/^4\.5 leeks\n1700 ml stock\n/);
  await expect(copy).not.toHaveValue(/butter/);
  await expectSoundScreen(page);
});

test('shopping can be skipped, and any step opened from any other', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto(`/plan/?id=${PLAN}`);
  await signIn(page);
  const steps = page.getByRole('navigation', { name: 'Steps for this meal' });
  await expect(steps.getByRole('link')).toHaveCount(6);
  await steps.getByRole('link', { name: 'Shop' }).click();
  await expect(page).toHaveURL(`/shop/?id=${PLAN}`);
  await steps.getByRole('link', { name: 'Plan' }).click();
  await agreeHowMuch(page);
  await page.getByRole('button', { name: 'Skip shopping: start the cook' }).click();
  await expect(page).toHaveURL(`/cook/?id=${PLAN}`);
  expect(home.changes.at(-1)).toBe('POST /cooks');
});

test('a second cook cannot be started over the first, and it says why', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto(`/plan/?id=${PLAN}`);
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Eat at 13:30');
  await agreeHowMuch(page);
  await expect(page.getByText(/^Made for the/)).toBeVisible();
  home.refuseWith = CONFLICT;
  await page.getByRole('button', { name: 'Skip shopping: start the cook' }).click();
  await expect(page.getByText('Something is already being cooked.')).toBeVisible();
});

for (const [what, button] of [
  ['a meal', /start the cook/],
  ['its prep', /^Start with timers: .*puddings/],
] as const) {
  test(`${what} cooked somewhere else starts there, not at home`, async ({ page }) => {
    const home = await inventStore(page);
    home.plan = { ...home.plan, kitchen: 'away' };
    await page.goto(`/plan/?id=${PLAN}`);
    await signIn(page);
    await agreeHowMuch(page);
    await page.getByRole('button', { name: button }).click();
    await expect.poll(() => home.cookedIn).toBe('away');
  });
}

test('after someone else changed the meal first, theirs is shown', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto(`/plan/?id=${PLAN}`);
  await signIn(page);
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toHaveText('Eat at 13:30');
  const [starter, main] = home.plan.courses;
  if (!starter || !main) throw new Error('the invented plan has two courses');
  const later = { ...main, serveAt: '2031-01-05T14:10:00+00:00' };
  home.plan = { ...home.plan, courses: [starter, later] };
  home.refuseWith = CONFLICT;
  await page.getByRole('button', { name: /15 minutes later/ }).click();
  await expect(page.getByText(/Their version is shown now/)).toBeVisible();
  await expect(title).toHaveText('Eat at 14:10');
});

test('someone no longer listed is taken off a meal when it is saved again', async ({ page }) => {
  const home = await inventStore(page);
  home.coming = { ids: ['gone', 'robin'], others: 0 };
  await page.goto(`${MENU}&plan=${PLAN}`);
  await signIn(page);
  await page.getByRole('button', { name: /build the plan/ }).click();
  await page.waitForURL(/\/plan\//);
  expect(home.coming.ids).toEqual(['robin']);
});
