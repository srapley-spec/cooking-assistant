import { expect, test, type Page } from '@playwright/test';
import { menu, recipes } from '../fixtures/index.ts';
import { inventHousehold } from './invented-home.ts';
import { expectSoundScreen } from './screen.ts';

const nameOf = (id: string): string => recipes[id]?.name ?? '';
const soup = nameOf('example-soup');
const roast = nameOf('example-roast');
const butter = nameOf('example-butter');

const row = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(`^${name}`) });
/** The iPad and the HomeView are wide enough for the list and the recipe together. */
const isWide = () => !test.info().project.name.endsWith('phone');

test.beforeEach(({ page }) => inventHousehold(page, false));

test('it opens on every recipe, on a menu or not', async ({ page }) => {
  await page.goto('/recipes/');
  const all = page.getByRole('region', { name: 'All recipes, newest first' });
  await expect(all.getByRole('link')).toHaveCount(Object.keys(recipes).length);
  // The choices fewer people make are out of the way until asked for.
  const more = page.getByRole('button', { name: 'Filter' });
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('group', { name: 'Time of year' })).toHaveCount(0);
  await more.click();
  await expect(page.getByRole('button', { name: 'All recipes' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('group', { name: 'Show', exact: true })).toHaveCount(0);
  await expectSoundScreen(page);
});

test('a search finds a recipe by where it is from and how it is filed, and a menu by its name', async ({
  page,
}) => {
  await page.goto('/recipes/');
  const search = page.getByLabel('Search by name, ingredient or source');
  await search.fill('invented lunch');
  await expect(row(page, soup)).toBeVisible();
  await expect(row(page, roast)).toHaveCount(0);
  await search.fill(menu.name);
  await page.getByRole('region', { name: 'Menus' }).getByRole('link').click();
  await expect(page).toHaveURL(`/menu/?id=${menu.id}`);
});

test('a menu holds its courses, and they hold their dishes', async ({ page }) => {
  await page.goto('/recipes/');
  await page.getByRole('button', { name: 'Filter' }).click();
  await page.getByRole('button', { name: 'By menu' }).click();
  await expect(page.getByRole('heading', { name: menu.name })).toBeVisible();
  const starter = page.getByRole('button', { name: /^Starter/ });
  await expect(starter).toContainText('1 dish');
  await expect(row(page, soup)).toBeVisible();
  await starter.click();
  await expect(row(page, soup)).toBeHidden();
  await expect(row(page, roast)).toBeVisible();
  await expectSoundScreen(page);
});

test('a search finds a dish by an ingredient, says so when nothing matches, and stays in the address', async ({
  page,
}) => {
  await page.goto('/recipes/');
  const search = page.getByLabel('Search by name, ingredient or source');
  await search.fill('leeks');
  await expect(row(page, soup)).toBeVisible();
  await expect(row(page, roast)).toHaveCount(0);
  await page.reload();
  await expect(search).toHaveValue('leeks');
  await expect(row(page, roast)).toHaveCount(0);
  await search.fill('nothing like this');
  await expect(page.getByText('Nothing matches.')).toBeVisible();
});

test('parts have a list of their own, which says where each is used', async ({ page }) => {
  await page.goto('/recipes/');
  await page.getByRole('button', { name: 'Filter' }).click();
  await page.getByRole('button', { name: 'All parts' }).click();
  await expect(row(page, butter)).toContainText(`Part of ${roast}`);
  await expect(page.getByRole('heading', { name: menu.name })).toHaveCount(0);
});

test('a filter narrows the list, and All brings it back', async ({ page }) => {
  await page.goto('/recipes/?view=dishes');
  const meals = page.getByRole('group', { name: 'Type of meal' });
  await meals.getByRole('button', { name: 'Lunch' }).click();
  await expect(row(page, roast)).toHaveCount(0);
  await meals.getByRole('button', { name: 'All' }).click();
  await expect(row(page, roast)).toBeVisible();
});

test('a recipe opens beside the list where there is room, and on its own page where not', async ({
  page,
}) => {
  await page.goto('/recipes/');
  await row(page, roast).click();
  if (isWide()) {
    await expect(page).toHaveURL('/recipes/?open=example-roast');
    await expect(row(page, roast)).toHaveAttribute('aria-current', 'true');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Recipes');
  } else {
    await expect(page).toHaveURL('/recipes/example-roast');
  }
  await expect(page.getByRole('heading', { name: roast })).toBeVisible();
});

test('if the recipes cannot be fetched it says so, and trying again works', async ({ page }) => {
  let online = false;
  await page.route('**/data/catalogue.json', (route) =>
    online ? route.fallback() : route.abort(),
  );
  await page.goto('/recipes/');
  await expect(page.getByRole('status')).toContainText('Something went wrong');
  online = true;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('region', { name: 'All recipes' })).toBeVisible();
});

test('a recipe can be added from the list of recipes', async ({ page }) => {
  await page.goto('/recipes/');
  // It is in the bar, which is there however far down the list somebody is.
  await page.getByRole('link', { name: 'Add a recipe', exact: true }).click();
  await expect(page).toHaveURL('/add/');
});

test('a choice that is put away is still said, can be taken away there, and making one moves nothing', async ({
  page,
}) => {
  await page.goto('/recipes/');
  const filter = page.getByRole('button', { name: 'Filter' });
  await filter.click();
  const season = page.getByRole('group', { name: 'Time of year' });
  const winter = season.getByRole('button', { name: 'Winter' });
  /** Measured from the search above them, which stays whatever the page under it does. */
  const search = page.getByRole('searchbox');
  const below = async () =>
    ((await winter.boundingBox())?.y ?? NaN) - ((await search.boundingBox())?.y ?? NaN);
  const before = await below();
  await winter.click();
  await expect(winter).toHaveAttribute('aria-pressed', 'true');
  expect(await below()).toBe(before);

  await page.getByRole('button', { name: 'Done' }).click();
  await expect(season).toHaveCount(0);
  await expectSoundScreen(page);
  await page.getByRole('button', { name: 'Winter: remove' }).click();
  await expect(page.getByRole('group', { name: 'Chosen under Filter' })).toHaveCount(0);
  await expect(page).toHaveURL('/recipes/');
  // The keyboard is still among the choices, so the next one is a step away.
  await page.keyboard.press('Tab');
  await expect(search).toBeFocused();
});

test('what an address asks for is said at once, though the choices are put away', async ({
  page,
}) => {
  await page.goto('/recipes/?allergens=gluten-free&view=dishes');
  const chosen = page.getByRole('group', { name: 'Chosen under Filter' });
  await expect(chosen.getByRole('button')).toHaveText([/^Gluten-free/, /^All dishes/]);
  await expect(page.getByText(/^Only what somebody has checked\./)).toBeVisible();
  await chosen.getByRole('button', { name: 'Gluten-free: remove' }).click();
  await expect(page).toHaveURL('/recipes/?view=dishes');
});

test('the recipes start in the top third of a phone', async ({ page }) => {
  test.skip(isWide(), 'only a phone is this short of room');
  await page.goto('/recipes/');
  const first = page.getByRole('region', { name: 'All recipes' }).getByRole('link').first();
  const top = (await first.boundingBox())?.y ?? NaN;
  expect(top).toBeLessThan((page.viewportSize()?.height ?? 0) / 3);
});

test('a recipe saved since the site was built is listed, found and opened', async ({ page }) => {
  const pie = { ...recipes['example-soup'], id: 'new-pie', name: 'New pie' };
  await page.addInitScript(() => localStorage.setItem('device-token', 'example-token'));
  await page.route('**/api/v1/library', (route) =>
    route.fulfill({ json: { v: 1, recipes: { [pie.id]: pie }, menus: {} } }),
  );
  await page.goto('/recipes/?view=dishes&text=pie');
  await row(page, pie.name).click();
  await expect(page).toHaveURL(/open=new-pie/);
  await expect(page.getByRole('heading', { name: pie.name })).toBeVisible();
  await expect(page.getByText('Ingredients', { exact: true })).toBeVisible();
  if (!isWide()) await expect(page.getByRole('link', { name: 'All recipes' })).toBeVisible();
  await expectSoundScreen(page);
});

/**
 * Run in the page, which these tests have no types for. A long type of meal and a long detail are
 * given to the row that says what it contains, as no example has both.
 */
const CROWD_THE_ROW = `(() => {
  const words = [...document.querySelectorAll('.row__allergens')].find((one) =>
    one.textContent.includes('Contains gluten'),
  );
  const text = words.closest('.row__text');
  // Where nothing is known of who has cooked it, the row has no such line yet, so it is given one.
  const line = text.querySelector('.row__marked') ?? document.createElement('span');
  line.className = 'row__marked';
  words.before(line);
  const mark = document.createElement('span');
  mark.className = 'cooked-mark';
  mark.textContent = 'Not cooked yet';
  line.prepend(mark);
  const tab = document.createElement('span');
  tab.className = 'tab tab--in-line tabbed--dish-1';
  tab.textContent = 'Breakfast and brunch and elevenses';
  line.prepend(tab);
  const detail = document.createElement('span');
  detail.className = 'caption';
  detail.textContent = 'Any time of year · Part of a dish with a long name of its own';
  line.append(detail);
  const inside = (one, box) => one.left >= box.left - 1 && one.right <= box.right + 1;
  const row = words.closest('.row').getBoundingClientRect();
  const tops = [...line.children].map((one) => Math.round(one.getBoundingClientRect().top + one.getBoundingClientRect().height / 2));
  return {
    wordsWhole: words.scrollWidth <= words.clientWidth && inside(words.getBoundingClientRect(), row),
    lineInside: [...line.children].every((one) => inside(one.getBoundingClientRect(), row)),
    oneLine: Math.max(...tops) - Math.min(...tops) <= 2,
    things: line.children.length,
  };
})()`;

test('what a recipe contains is read in full on its row, however crowded the line above it', async ({
  page,
}) => {
  await inventHousehold(page);
  await page.goto('/recipes/');
  await expect(page.locator('.row__allergens').first()).toBeVisible();
  const row = await page.evaluate<{
    wordsWhole: boolean;
    lineInside: boolean;
    oneLine: boolean;
    things: number;
  }>(CROWD_THE_ROW);
  expect(row.things).toBeGreaterThanOrEqual(3);
  expect(row).toMatchObject({ wordsWhole: true, lineInside: true, oneLine: true });
});
