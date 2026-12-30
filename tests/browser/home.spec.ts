import { expect, test, type Locator } from '@playwright/test';
import site from '../../packages/site/site.config.json' with { type: 'json' };
import { menu, plan, recipes } from '../fixtures/index.ts';
import { inventHousehold } from './invented-home.ts';
import { expectSoundScreen } from './screen.ts';

const soup = recipes['example-soup']?.name ?? '';

test('it shows the meal planned, what is waiting, favourites and ideas for now', async ({
  page,
}) => {
  await inventHousehold(page);
  await page.goto('/');
  await expect(page).toHaveTitle(site.name);
  const planned = page.getByRole('region', { name: 'Planned · Sunday 5 January' });
  await expect(planned).toContainText(menu.name);
  await expect(planned.getByRole('link')).toHaveAttribute('href', `/plan/?id=${plan.id}`);
  await expect(page.getByRole('link', { name: /Drafts to check/ })).toContainText('1');
  await expect(page.getByRole('link', { name: new RegExp(soup) })).toBeVisible();
  await expect(page.getByRole('link', { name: /Meals with no record yet/ })).toContainText('1');
  await expect(page.getByRole('link', { name: /^Signed in/ })).toHaveAttribute('href', '/devices/');
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(0);
  await expect(page.getByText('6 dishes')).toHaveCount(0);
  await expectSoundScreen(page);
});

test('each favourite shows the faces of those who love it', async ({ page }) => {
  await inventHousehold(page);
  await page.goto('/');
  const loved = page.getByRole('link', { name: /Loved by Sam and Kit/ });
  await expect(loved).toHaveCount(1);
  await expect(loved).toContainText(soup);
  await expect(loved.locator('img')).toHaveCount(2);
});

test('the one thing in progress is a cook, when there is one', async ({ page }) => {
  const household = await inventHousehold(page);
  await page.goto('/');
  await expect(page.getByText('Waiting for you')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Cooking now' })).toHaveCount(0);
  household.cooking = true;
  await page.reload();
  const now = page.getByRole('region', { name: 'Cooking now' });
  await expect(now.getByRole('link')).toHaveAttribute('href', '/cook/');
});

test('without signing in it shows only what is public', async ({ page }) => {
  await inventHousehold(page, false);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Cooked recently' })).toBeVisible();
  await expect(page.getByText('Waiting for you')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Favourites' })).toHaveCount(0);
  await expectSoundScreen(page);
  const ways = page.getByRole('link', { name: 'Sign in' });
  // One in the corner, and one on the card that says why.
  await expect(ways).toHaveCount(2);
  for (const way of await ways.all()) await expect(way).toHaveAttribute('href', '/sign-in/');
  await ways.first().click();
  await expect(page.getByLabel('Household code')).toBeVisible();
});

test('the face of whoever is signed in is in the top right, and opens what is theirs', async ({
  page,
}) => {
  const household = await inventHousehold(page);
  household.face = true;
  await page.goto('/');
  const me = page.getByRole('link', { name: 'Signed in as Laura' });
  await expect(me.locator('img')).toBeVisible();
  const [box, title] = await Promise.all([
    me.boundingBox(),
    page.getByRole('heading', { level: 1 }).boundingBox(),
  ]);
  expect(box?.x).toBeGreaterThanOrEqual((title?.x ?? Number.NaN) + (title?.width ?? Number.NaN));
  await expectSoundScreen(page);
  await expect(me).toHaveAttribute('href', '/devices/');
});

test('one request failing hides nothing else, and is admitted', async ({ page }) => {
  const household = await inventHousehold(page);
  household.broken = ['/drafts'];
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('something may be missing');
  await expect(page.getByRole('region', { name: /^Planned/ })).toBeVisible();
});

test('a search goes to Recipes with what was typed', async ({ page }) => {
  await inventHousehold(page);
  await page.goto('/');
  await page.getByLabel('Search recipes').fill('leeks');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/recipes/?text=leeks');
  await expect(page.getByRole('link', { name: new RegExp(soup) })).toBeVisible();
});

test('the bar holds what is used every day, and an iPad’s sidebar the kitchen and people too', async ({
  page,
}, { project }) => {
  test.skip(project.name.endsWith('homeview'), 'The kitchen wall shows only the cook.');
  await inventHousehold(page);
  await page.goto('/');
  const shown = page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link')
    .filter({ visible: true });
  const everyDay = ['Home', 'Recipes', 'Add', 'Ideas', 'Week', 'Cook'];
  const all = [...everyDay, 'Kitchen', 'People'];
  await expect(shown).toHaveText(project.name.endsWith('ipad') ? all : everyDay);
});

test('adding a recipe comes straight after the search, before anything about a meal', async ({
  page,
}) => {
  const household = await inventHousehold(page);
  household.cooking = true;
  await page.goto('/');
  const add = page.getByRole('link', { name: 'Add a recipe from a photo or a link' });
  await expect(page.getByRole('region', { name: 'Cooking now' })).toBeVisible();
  const top = async (of: Locator) => (await of.boundingBox())?.y ?? Number.NaN;
  const [search, adding, cooking] = await Promise.all([
    top(page.getByLabel('Search recipes')),
    top(add),
    top(page.getByRole('region', { name: 'Cooking now' })),
  ]);
  expect(adding).toBeGreaterThan(search);
  expect(adding).toBeLessThan(cooking);
  await add.click();
  await expect(page).toHaveURL('/add/');
});

test('adding a recipe is in the bar, and the kitchen and people are at the foot of Home', async ({
  page,
}) => {
  await inventHousehold(page);
  await page.goto('/');
  const bar = page.getByRole('navigation', { name: 'Main' });
  await expect(bar.getByRole('link').first()).toHaveText('Home');
  const recipes = bar.getByRole('group', { name: 'Recipes' });
  await expect(recipes.getByRole('link', { name: 'Add a recipe' })).toBeVisible();
  await expect(recipes.getByRole('link')).toHaveText(['Home', 'Recipes', 'Add', 'Ideas']);
  await expect(bar.getByRole('group', { name: 'Cooking' }).getByRole('link')).toHaveText([
    'Week',
    'Cook',
  ]);
  const setUp = page.getByRole('region', { name: 'Set up' });
  await expect(setUp.getByRole('link', { name: /^Kitchen/ })).toHaveAttribute('href', '/kitchen/');
  await expect(setUp.getByRole('link', { name: /^People/ })).toHaveAttribute('href', '/people/');
  await bar.getByRole('link', { name: 'Add a recipe' }).click();
  await expect(page).toHaveURL('/add/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add a recipe');
  await expect(bar.getByRole('link', { name: 'Add a recipe' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expectSoundScreen(page);
});

test('cards side by side line up, and a title stops at three lines', async ({ page }) => {
  await inventHousehold(page);
  await page.goto('/');
  const shelf = page.locator('.shelf__tiles');
  await expect(shelf.first().locator('.tile')).toHaveCount(1);
  // The examples have one card to a shelf and no long name, so a second card is put beside it here.
  await shelf.first().evaluate((tiles) => {
    const card = tiles.firstElementChild;
    const beside = card?.cloneNode(true);
    const title = card?.querySelector('.section-title');
    if (!beside || !title) throw new Error('the shelf has a card with a title');
    title.textContent = `${title.textContent} with a name that runs on and on and on, far past what a card has room for`;
    tiles.append(beside);
  });
  const { lines, tops } = await shelf.first().evaluate((tiles) => {
    const top = (one: Element | null) => one && Math.round(one.getBoundingClientRect().top);
    const title = tiles.querySelector('.section-title');
    if (!title) throw new Error('a card has a title');
    const lineHeight = Number.parseFloat(getComputedStyle(title).lineHeight);
    return {
      lines: Math.round(title.getBoundingClientRect().height / lineHeight),
      tops: [...tiles.querySelectorAll('.tile')].map((tile) => ({
        title: top(tile.querySelector('.section-title')),
        detail: top(tile.querySelector('.caption')),
      })),
    };
  });
  expect(lines).toBe(3);
  expect(tops.length).toBeGreaterThan(1);
  expect(new Set(tops.map(({ title }) => title)).size).toBe(1);
  expect(new Set(tops.map(({ detail }) => detail)).size).toBe(1);
});
