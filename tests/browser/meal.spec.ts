import { expect, test } from '@playwright/test';
import { signIn } from './invented-cook.ts';
import { CONFLICT, inventStore, PLAN, type InventedStore } from './invented-store.ts';
import { expectSoundScreen } from './screen.ts';

const MENU = '/menu/?id=example-lunch';
/** The first step of what is done beforehand for the puddings. */
const PUDDINGS = 'example-batch-puddings/batter';
/** Everything sent that changes a meal, or starts one. */
const mealChanges = ({ changes }: InventedStore) =>
  changes.filter((change) => /\/(plans|cooks)/.test(change));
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

test('the plan shows every step, what to check, and a step’s details', async ({ page }) => {
  await inventStore(page);
  await page.goto(`/plan/?id=${PLAN}`);
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Eat at 13:30');
  await expect(page.getByText('Check before serving')).toBeVisible();
  await expect(page.getByText(/^Robin, no celery: check Example soup/)).toBeVisible();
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

test('what is in the house is unticked, and the rest can be copied', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto(`/shop/?id=${PLAN}`);
  await signIn(page);
  await page.getByRole('checkbox', { name: '4.5 leeks' }).uncheck();
  await expect(page.getByText('Add 10 of 11 to Reminders')).toBeVisible();
  await expect.poll(() => [...home.have]).toEqual(['leeks-count']);
  await page.getByRole('button', { name: 'Add 10 of 11 to Reminders' }).click();
  await expect(page.getByLabel('The list, to copy')).toHaveValue(/^1700 ml stock\n/);
  await expectSoundScreen(page);
});

test('a tick that was not saved goes back, and says so', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto(`/shop/?id=${PLAN}`);
  await signIn(page);
  await expect(page.getByRole('checkbox', { name: '4.5 leeks' })).toBeChecked();
  home.refuseWith = { status: 503, json: null };
  await page.getByRole('checkbox', { name: '4.5 leeks' }).click();
  await expect(page.getByText('Something went wrong. Try again.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: '4.5 leeks' })).toBeChecked();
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
  await page.getByRole('button', { name: 'Skip shopping: start the cook' }).click();
  await expect(page).toHaveURL(`/cook/?id=${PLAN}`);
  expect(home.changes.at(-1)).toBe('POST /cooks');
});

test('choices not saved yet are still there after looking at other stages', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto(`${MENU}&plan=${PLAN}`);
  await signIn(page);
  await page.getByRole('switch', { name: 'Example soup' }).click();
  const steps = page.getByRole('navigation', { name: 'Steps for this meal' });
  await steps.getByRole('link', { name: 'Plan' }).click();
  await expect(page.getByText(/changed under Choose is not saved/)).toBeVisible();
  await expectSoundScreen(page);
  expect(mealChanges(home)).toEqual([]);
  await steps.getByRole('link', { name: 'Choose' }).click();
  await expect(page.getByText('3 of 4 dishes chosen')).toBeVisible();
  await expect(page.getByText(/^These are your choices from before/)).toBeVisible();
  await page.getByRole('button', { name: /build the plan/ }).click();
  await page.waitForURL(/\/plan\//);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Eat at 13:30');
  await expect(page.getByText(/changed under Choose/)).toHaveCount(0);
});

test('choices made over an older save are not put over a newer one', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto(`${MENU}&plan=${PLAN}`);
  await signIn(page);
  await page.getByRole('switch', { name: 'Example soup' }).click();
  home.revision += 1;
  await page.reload();
  await expect(page.getByText(/^This meal was saved again/)).toBeVisible();
  await expect(page.getByText('4 of 4 dishes chosen')).toBeVisible();
});

test('when who is coming is not saved, the choices stay with the meal that was', async ({
  page,
}) => {
  const home = await inventStore(page);
  Object.assign(home, { refuseWith: { status: 500, json: null }, refusing: /\/coming$/ });
  await page.goto(MENU);
  await page.getByRole('button', { name: /build the plan/ }).click();
  await signIn(page);
  await page.getByRole('button', { name: 'Robin' }).click();
  await page.getByRole('button', { name: /build the plan/ }).click();
  await expect(page.getByText('Something went wrong. Try again.')).toBeVisible();
  await expect(page).toHaveURL(`${MENU}&plan=${PLAN}`);

  const steps = page.getByRole('navigation', { name: 'Steps for this meal' });
  await steps.getByRole('link', { name: 'Plan' }).click();
  await expect(page.getByText(/changed under Choose is not saved/)).toBeVisible();
  await steps.getByRole('link', { name: 'Choose' }).click();
  await expect(page.getByText(/^These are your choices from before/)).toBeVisible();

  home.refuseWith = null;
  await page.getByRole('button', { name: /build the plan/ }).click();
  await page.waitForURL(/\/plan\//);
  expect(home.coming?.ids).toEqual(['robin']);
  // One meal, saved again: never a second one.
  expect(home.changes.filter((change) => change === 'POST /plans')).toHaveLength(1);
  // Nothing is left over to be offered for the next meal made from this menu.
  await page.goto(MENU);
  await expect(page.getByText(/^These are your choices/)).toHaveCount(0);
});

test('while a meal is cooked its plan leads back to the cook, and cannot start or move it', async ({
  page,
}) => {
  const home = await inventStore(page);
  home.cook = { id: 'example-cook', state: 'cooking' };
  await page.goto(`/plan/?id=${PLAN}`);
  await signIn(page);
  await expect(page.getByText(/does not change the cook that is running/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to the cook' })).toHaveAttribute(
    'href',
    `/cook/?id=${PLAN}`,
  );
  await expect(page.getByRole('button', { name: /start the cook/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /15 minutes later/ })).toHaveCount(0);
  await expectSoundScreen(page);
});

test('Back after saving a new meal returns to that meal, not to a fresh one', async ({ page }) => {
  await inventStore(page);
  await page.goto(MENU);
  await page.getByRole('button', { name: /build the plan/ }).click();
  await signIn(page);
  await page.getByRole('button', { name: /build the plan/ }).click();
  await page.waitForURL(/\/plan\//);
  await page.goBack();
  await expect(page).toHaveURL(`${MENU}&plan=${PLAN}`);
});

test('a recipe is read without leaving the meal', async ({ page }) => {
  await inventStore(page);
  await page.goto(MENU);
  await page.getByRole('button', { name: 'See the recipe: Example soup' }).click();
  await expect(page.getByText('Slice the leeks').first()).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Hide the recipe: Example soup' }).click();
  await expect(page.getByText('Slice the leeks')).toHaveCount(0);
});

test('stages of a meal nobody has planned say what will be there', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto('/debrief/?menu=example-lunch');
  await signIn(page);
  await expect(page.getByText('What will be here')).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('link', { name: 'Choose what to eat' }).click();
  await expect(page).toHaveURL(MENU);
  expect(mealChanges(home)).toEqual([]);
});

test('a second cook cannot be started over the first, and it says why', async ({ page }) => {
  const home = await inventStore(page);
  await page.goto(`/plan/?id=${PLAN}`);
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Eat at 13:30');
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
