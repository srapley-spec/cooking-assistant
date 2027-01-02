/** Meals on days, and one shopping list for all of them. */
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './invented-cook.ts';
import { FROZEN } from './invented-freezer.ts';
import { inventWeek, LUNCH, SOUP, type InventedWeek } from './invented-week.ts';
import { expectSoundScreen } from './screen.ts';

const isPad = () => test.info().project.name.endsWith('ipad');

test.use({ timezoneId: 'Europe/London' });
test.skip(({ viewport }) => viewport?.height === 640, 'The kitchen wall shows only the cook.');

async function openWeek(page: Page, address = '/week/'): Promise<InventedWeek> {
  const week = await inventWeek(page);
  await page.goto(address);
  await signIn(page);
  return week;
}
const openShopping = (page: Page) => openWeek(page, '/week/?view=shopping');
const meal = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const group = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

test('the week shows every day, what is cooked on each, and every stage of each meal', async ({
  page,
}) => {
  await openWeek(page);
  await expect(page.getByRole('heading', { name: 'Today · Saturday 4 January' })).toBeVisible();
  await expect(page.getByText('Nothing planned.')).toHaveCount(5);
  const lunch = meal(page, 'Example lunch');
  await expect(lunch).toContainText('Menu · 2 courses · eat at 12:30 and 13:30 · for 6');
  await expect(lunch).toContainText('0 of 11 in the house');
  await expect(meal(page, 'Example soup')).toContainText('1 dish · eat at 12:30 · for 6');
  const stages = page.getByRole('navigation', { name: 'Stages of Example soup' });
  await expect(stages.getByRole('link')).toHaveCount(6);
  await expect(page.getByRole('navigation', { name: 'Main' }).locator('[aria-current]')).toHaveText(
    'Week',
  );
  await expectSoundScreen(page);
  await stages.getByRole('link', { name: 'Shop' }).click();
  await expect(page).toHaveURL(`/shop/?id=${SOUP}`);
});

test('a dish found by searching goes on a day, and can be taken off again', async ({ page }) => {
  const week = await openWeek(page);
  await page.getByRole('button', { name: 'Add a meal for Wednesday' }).click();
  await expect(page.getByText('What are you cooking on Wednesday?')).toBeVisible();
  await page.getByLabel('Search your recipes').fill('roast');
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Add Example roast bird' }).click();
  const added = page.getByText(/^Example roast bird added to Wednesday, for 2 people at 18:30/);
  await expect(added).toBeVisible();
  expect(week.plans.at(-1)).toMatchObject({
    name: 'Example roast bird',
    date: '2031-01-08',
    courses: [{ dishes: ['example-roast'], serveAt: '2031-01-08T18:30:00+00:00' }],
  });
  expect(week.plans.at(-1)).not.toHaveProperty('menu');
  await page.getByRole('button', { name: /^Undo/ }).click();
  await expect(meal(page, 'Example roast bird')).toHaveCount(0);
  expect(week.plans.map(({ id }) => id)).toEqual([LUNCH, SOUP]);
});

test('a favourite offered for a day shows who loves it', async ({ page }) => {
  await openWeek(page);
  await page.getByRole('button', { name: 'Add a meal for today' }).click();
  const offers = page.getByRole('region', { name: 'Add a meal today' }).getByRole('listitem');
  const loved = offers.filter({ hasText: 'Loved by' });
  await expect(loved).toHaveCount(1);
  await expect(loved).toContainText('Example soup');
  await expect(loved).toContainText('Loved by Sam and Kit');
  await expect(loved.locator('img')).toHaveCount(2);
  await expectSoundScreen(page);
});

test('a menu goes on a day too', async ({ page }) => {
  const week = await openWeek(page);
  await page.getByRole('button', { name: 'Add a meal for today' }).click();
  await page.getByRole('button', { name: 'A menu' }).click();
  await page.getByRole('button', { name: 'Add Example lunch' }).click();
  await expect(page.getByText(/^Example lunch added to today/)).toBeVisible();
  expect(week.plans.at(-1)).toMatchObject({ menu: 'example-lunch', date: '2031-01-04' });
});

test('a meal moves to another day at the same time, and back', async ({ page }) => {
  const week = await openWeek(page);
  const soupAt = () => week.plans.find(({ id }) => id === SOUP)?.courses[0]?.serveAt;
  await page.getByRole('button', { name: 'Move: Example soup', exact: true }).click();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Fri 10 Jan' }).click();
  await expect(page.getByText('Example soup moved to Friday.')).toBeVisible();
  expect(soupAt()).toBe('2031-01-10T12:30:00+00:00');
  await page.getByRole('button', { name: /^Undo/ }).click();
  await expect.poll(soupAt).toBe('2031-01-06T12:30:00+00:00');
});

test('taking a meal off takes two taps, and says what stays on the list', async ({ page }) => {
  const week = await inventWeek(page);
  week.sent.set(`${SOUP}/leeks-count`, { quantity: 4.5 });
  await page.goto('/week/');
  await signIn(page);
  await page.getByRole('button', { name: 'Remove: Example soup' }).click();
  await expect(page.getByText(/Still on the Reminders list for it: 1 thing\./)).toBeVisible();
  await expectSoundScreen(page);
  expect(week.plans).toHaveLength(2);
  await page.getByRole('button', { name: 'Remove Example soup' }).click();
  await expect(page.getByText('Example soup taken off Monday.')).toBeVisible();
  expect(week.plans.map(({ id }) => id)).toEqual([LUNCH]);
  await expect(page.getByRole('button', { name: /^Undo/ })).toHaveCount(0);
});

test('a meal being cooked stays where it is, and one that no longer works says why', async ({
  page,
}) => {
  const week = await inventWeek(page);
  Object.assign(week, { cook: { id: 'example-cook', state: 'cooking' }, broken: [SOUP] });
  await page.goto('/week/');
  await signIn(page);
  await expect(
    meal(page, 'Example lunch').getByRole('link', { name: 'Cook under way' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Move: Example lunch', exact: true })).toHaveCount(
    0,
  );
  const soup = meal(page, 'Example soup');
  await expect(soup).toContainText('there is no recipe "gone"');
  await expect(soup.getByRole('link', { name: 'Plan needs a look' })).toBeVisible();
  await expectSoundScreen(page);
});

test('a dish planned on its own opens in Choose, and keeps its day', async ({ page }) => {
  const week = await openWeek(page);
  const stages = page.getByRole('navigation', { name: 'Stages of Example soup' });
  await stages.getByRole('link', { name: 'Choose' }).click();
  await expect(page).toHaveURL(`/menu/?plan=${SOUP}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Example soup');
  await expect(page.getByLabel('Day', { exact: true })).toHaveValue('2031-01-06');
  await page.getByRole('button', { name: 'One more person' }).click();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: /build the plan/ }).click();
  await page.waitForURL(`/plan/?id=${SOUP}`);
  const saved = week.plans.find(({ id }) => id === SOUP);
  expect(saved).toMatchObject({ headCount: 7, date: '2031-01-06', name: 'Example soup' });
  expect(saved).not.toHaveProperty('menu');
});

test('the same food for two meals is one line, and a tick says it is in the house', async ({
  page,
}) => {
  const week = await openShopping(page);
  const leeks = page.getByRole('checkbox', { name: /^9 leeks/ });
  await expect(leeks).not.toBeChecked();
  await expect(page.getByText('Sun Example lunch 4.5 · Mon Example soup 4.5')).toBeVisible();
  await expectSoundScreen(page);
  await leeks.click();
  await expect(group(page, 'In the house').getByRole('checkbox', { name: /leeks/ })).toBeChecked();
  expect([...week.have].sort()).toEqual([`${LUNCH}/leeks-count`, `${SOUP}/leeks-count`].sort());
  await page.getByRole('checkbox', { name: /leeks/ }).click();
  await expect(group(page, 'To buy').getByRole('checkbox', { name: /leeks/ })).not.toBeChecked();
});

test('the list can stop at a day', async ({ page }) => {
  await openShopping(page);
  await page.getByRole('button', { name: 'Sun 5 Jan' }).click();
  await expect(page.getByRole('checkbox', { name: /^4\.5 leeks/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Example soup.*for 6/ })).toHaveCount(0);
});

test('the stages in a card are not pinned, so nothing leaves room for them at the top', async ({
  page,
}) => {
  await openWeek(page);
  await expect(page.getByRole('link', { name: /^Choose/ }).first()).toBeVisible();
  await expect(page.locator('html')).toHaveCSS('scroll-padding-top', '0px');
});

test('a tick that was not saved goes back, and says so', async ({ page }) => {
  const week = await openShopping(page);
  const leeks = page.getByRole('checkbox', { name: /leeks/ });
  await expect(leeks).toBeVisible();
  week.refuseWith = { status: 503, json: null };
  await leeks.click();
  await expect(leeks).not.toBeChecked();
  // It is said where the person is, however far down the list that was.
  await page.getByRole('checkbox').last().click();
  await expect(page.getByText('Something went wrong. Try again.')).toBeInViewport();
});

test('with no Reminders the list can be copied, noted as sent, and then brought home', async ({
  page,
}) => {
  const week = await openShopping(page);
  await page.getByRole('button', { name: /^Add \d+ new to Reminders/ }).click();
  await expect(page.getByLabel('The list, to copy')).toHaveValue(/9 leeks/);
  expect(week.changes).toEqual([]);
  await page.getByRole('button', { name: /^These are on a list now/ }).click();
  await expect(
    group(page, 'On the Reminders list').getByRole('checkbox', { name: /leeks/ }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Nothing new to add to Reminders' }),
  ).toBeDisabled();
  await expect(page.getByLabel('The list, to copy')).toHaveCount(0);
  await expectSoundScreen(page);
  await page.getByRole('button', { name: /^Back from the shop/ }).click();
  await expect(group(page, 'On the Reminders list')).toContainText('Nothing here.');
  await expect(page.getByRole('button', { name: /^Back from the shop/ })).toHaveCount(0);
});

test('a meal that needs more says what is on the list and what is still to add', async ({
  page,
}) => {
  const week = await inventWeek(page);
  week.sent.set(`${LUNCH}/leeks-count`, { quantity: 4.5 });
  await page.goto('/week/?view=shopping');
  await signIn(page);
  await expect(page.getByText(/On the list: 4\.5 leeks\. Still to add: 4\.5 leeks/)).toBeVisible();
  await expect(page.getByRole('button', { name: /new and 1 top-up to Reminders/ })).toBeVisible();
  await expectSoundScreen(page);
});

test('spare food is offered to what needs it, and can be cleared', async ({ page }) => {
  const week = await inventWeek(page);
  week.spare = [{ id: 'leeks-count', item: 'leeks', text: '2 leeks', quantity: 2 }];
  await page.goto('/week/?view=shopping');
  await signIn(page);
  await expect(page.getByText('2 leeks spare in the house')).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Use it: 2 leeks spare' }).click();
  await expect.poll(() => week.changes).toEqual(['PUT /shopping/leeks-count']);
  await page.getByRole('button', { name: 'Clear 2 leeks' }).click();
  await expect(page.getByText('In the house, not needed by a meal')).toHaveCount(0);
});

test('on an iPad the days and the list are side by side, and one meal can be picked out', async ({
  page,
}) => {
  test.skip(!isPad(), 'A phone shows one at a time.');
  await openWeek(page);
  await expect(page.getByRole('checkbox', { name: /^9 leeks/ })).toBeVisible();
  const only = page.getByRole('button', { name: 'Show only its shopping: Example soup' });
  await only.click();
  await expect(page.getByRole('checkbox', { name: /^4\.5 leeks/ })).toBeVisible();
  await expect(page.getByText('Only what Example soup needs.')).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Show the list for every meal' }).click();
  await expect(page.getByRole('checkbox', { name: /^9 leeks/ })).toBeVisible();
});

test('a meal’s own Shop stage is the same list, only for that meal', async ({ page }) => {
  const week = await openWeek(page, `/shop/?id=${SOUP}`);
  await page.getByRole('checkbox', { name: /^4\.5 leeks/ }).click();
  await expect(group(page, 'In the house').getByRole('checkbox', { name: /leeks/ })).toBeChecked();
  expect([...week.have]).toEqual([`${SOUP}/leeks-count`]);
  await expect(page.getByRole('link', { name: 'Shop under way' })).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('link', { name: 'The list for every meal' }).click();
  await expect(
    page.getByText('Sun Example lunch 4.5 · Mon Example soup 4.5, in the house'),
  ).toBeVisible();
});

test('the freezer opens from both views, and says when something in it wants using', async ({
  page,
}) => {
  const { store } = await inventWeek(page);
  store.freezer = FROZEN;
  await page.goto('/week/');
  await signIn(page);
  const link = page.getByRole('link', { name: /^In the freezer/ });
  await expect(link).toContainText('1 thing past its best, still safe');
  await page.goto('/week/?view=shopping');
  await expect(link).toContainText('1 thing past its best, still safe');
  await expectSoundScreen(page);
  await expect(page.getByRole('link', { name: /^In the cupboard/ })).toHaveAttribute(
    'href',
    '/cupboard/',
  );
  await link.click();
  await expect(page).toHaveURL('/freezer/');
});

test('what is in the freezer is offered, and kept for the meal once somebody says', async ({
  page,
}) => {
  const week = await inventWeek(page);
  week.store.freezer = FROZEN.filter(({ id }) => id === 'leeks');
  await page.goto('/week/?view=shopping');
  await signIn(page);
  await expect(page.getByText('In the freezer: Leeks, 500 g. Is that enough?')).toBeVisible();
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Yes, use it: Leeks, 500 g, from the freezer' }).click();
  await expect.poll(() => week.changes).toEqual(['PUT /shopping/leeks-count/frozen']);
  const kept = page.getByRole('link', { name: /^From the freezer: / });
  await expect(kept).toContainText('Defrost it in the fridge the day before.');
  await expect(page.getByText('Is that enough?')).toHaveCount(0);
  await expectSoundScreen(page);
  await kept.click();
  await expect(page).toHaveURL('/freezer/');
});
